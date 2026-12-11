import type { EvenAppBridge } from '@evenrealities/even_hub_sdk';
import { repairBirdImageUrl } from '../net/bird-image-url';
import { emitPointEvent, setPersistedPoints } from '../points/events';
import {
	localDayKey,
	sessionPoints,
	weekStreakBonus,
	type SessionPointsBreakdown,
} from '../points/rules';
import { addWeek, isoWeekKey, weekStreak } from '../../server/shared/weeks';
import { readJSON, removeKey, setJournalBridge, writeJSON } from './storage';
import {
	EMPTY_JOURNAL_INDEX,
	JOURNAL_SCHEMA_VERSION,
	JOURNAL_STATS_VERSION,
	JOURNAL_STORAGE_KEYS,
	LIFE_LIST_SESSIONS_CAP,
	emptyJournalStats,
	sessionStorageKey,
	type JournalIndex,
	type JournalLifeListEntry,
	type JournalSession,
	type JournalSessionDetection,
	type JournalSessionPoints,
	type JournalStats,
	type SessionId,
} from './types';

type Listener = () => void;

interface JournalState {
	hydrated: boolean;
	index: JournalIndex;
}

let state: JournalState = { hydrated: false, index: EMPTY_JOURNAL_INDEX };
const listeners = new Set<Listener>();
let hydratePromise: Promise<void> | null = null;

// All index/session writes run through this single queue so overlapping
// commit/delete/backfill cannot lose each other's updates.
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
	const result = writeQueue.then(task);
	writeQueue = result.catch(() => undefined);
	return result;
}

function notify(): void {
	for (const l of listeners) l();
}

function repairImage<T extends { image_url: string }>(item: T): T {
	return { ...item, image_url: repairBirdImageUrl(item.image_url) };
}

function finiteNonNegative(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function stringList(value: unknown): string[] {
	return Array.isArray(value)
		? Array.from(new Set(value.filter((v): v is string => typeof v === 'string'))).sort()
		: [];
}

// `lifeListKeys` seeds `rewardedSpecies` for stats saved without it.
function sanitizeStats(raw: unknown, lifeListKeys: string[]): JournalStats | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const obj = raw as Partial<JournalStats>;
	if (typeof obj.version !== 'number' || !Number.isFinite(obj.version)) return undefined;
	return {
		version: obj.version,
		totalListenMs: finiteNonNegative(obj.totalListenMs),
		sessionCount: Math.floor(finiteNonNegative(obj.sessionCount)),
		activeWeeks: stringList(obj.activeWeeks),
		points: finiteNonNegative(obj.points),
		botdHeardDays: stringList(obj.botdHeardDays),
		dawnHeardDays: stringList(obj.dawnHeardDays),
		rewardedSpecies: stringList(obj.rewardedSpecies ?? lifeListKeys),
	};
}

function sanitizeIndex(raw: unknown): JournalIndex {
	if (!raw || typeof raw !== 'object') return { ...EMPTY_JOURNAL_INDEX, lifeList: {} };
	const obj = raw as Partial<JournalIndex>;
	const lifeList =
		obj.lifeList && typeof obj.lifeList === 'object'
			? Object.fromEntries(
					Object.entries(obj.lifeList as Record<string, JournalLifeListEntry>).map(
						([key, entry]) => [key, repairImage(entry)],
					),
				)
			: {};
	const stats = sanitizeStats(obj.stats, Object.keys(lifeList));
	return {
		schemaVersion: JOURNAL_SCHEMA_VERSION,
		sessionIds: Array.isArray(obj.sessionIds) ? obj.sessionIds.filter((id): id is string => typeof id === 'string') : [],
		lifeList,
		...(stats ? { stats } : {}),
	};
}

export async function initJournalRepository(bridge: EvenAppBridge): Promise<void> {
	setJournalBridge(bridge);
	if (hydratePromise) return hydratePromise;
	hydratePromise = (async () => {
		const raw = await readJSON<JournalIndex>(JOURNAL_STORAGE_KEYS.index);
		const index = sanitizeIndex(raw);
		state = { hydrated: true, index };
		setPersistedPoints(index.stats?.points ?? 0);
		notify();
		const stats = index.stats;
		if (!stats || stats.version < JOURNAL_STATS_VERSION) {
			// One-time, non-blocking, sequential: backfill missing stats, or only score the
			// saved sessions when stats exist (their totals cannot be rebuilt from sessions).
			void enqueue(stats ? annotateSessionPointsTask : recomputeStatsTask).catch((err) =>
				console.warn('[birdie] journal stats backfill failed', err),
			);
		}
	})();
	return hydratePromise;
}

export function subscribeJournal(listener: Listener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function getJournalState(): JournalState {
	return state;
}

export function getJournalIndex(): JournalIndex {
	return state.index;
}

// Must only be called from inside the write queue.
async function persistIndex(next: JournalIndex, releaseDraftPoints = 0): Promise<boolean> {
	state = { hydrated: true, index: next };
	setPersistedPoints(next.stats?.points ?? 0, releaseDraftPoints);
	notify();
	const ok = await writeJSON(JOURNAL_STORAGE_KEYS.index, next);
	if (!ok) console.warn('[birdie] journal index write failed');
	return ok;
}

export async function loadSession(id: SessionId): Promise<JournalSession | null> {
	const session = await readJSON<JournalSession>(sessionStorageKey(id));
	return session && { ...session, detections: session.detections.map(repairImage) };
}

function sessionDuration(session: Pick<JournalSession, 'startedAt' | 'endedAt'>): number {
	return Math.max(0, (session.endedAt || session.startedAt) - session.startedAt);
}

// Saved session records as stored, oldest first.
async function loadSessionRecords(ids: readonly SessionId[]): Promise<JournalSession[]> {
	const loaded: JournalSession[] = [];
	for (const id of ids) {
		const session = await readJSON<JournalSession>(sessionStorageKey(id));
		if (session) loaded.push(session);
	}
	return loaded.sort((a, b) => a.startedAt - b.startedAt);
}

// Score sessions in order, as if each had been committed after the ones before it.
function replaySessions(sessions: readonly JournalSession[]) {
	const known = new Set<string>();
	const botdDays = new Set<string>();
	const dawnDays = new Set<string>();
	const sessionScores = new Map<SessionId, JournalSessionPoints>();
	let weeks: string[] = [];
	let totalListenMs = 0;
	let points = 0;
	for (const session of sessions) {
		totalListenMs += sessionDuration(session);
		const breakdown = sessionPoints(session, {
			knownSpecies: known,
			botdHeardDays: botdDays,
			dawnHeardDays: dawnDays,
		});
		for (const day of breakdown.dawnDays) dawnDays.add(day);
		if (breakdown.botdDay) botdDays.add(breakdown.botdDay);
		for (const d of session.detections) {
			known.add(d.scientific_name);
			if (d.botd) botdDays.add(localDayKey(d.firstDetectedAt));
		}
		const week = isoWeekKey(session.startedAt);
		const score = scoreSession(breakdown, weekStreakBonus(weeks, week));
		sessionScores.set(session.id, score);
		points += score.total;
		weeks = addWeek(weeks, week);
	}
	const stats: JournalStats = {
		version: JOURNAL_STATS_VERSION,
		totalListenMs,
		sessionCount: sessions.length,
		activeWeeks: weeks,
		points,
		botdHeardDays: Array.from(botdDays).sort(),
		dawnHeardDays: Array.from(dawnDays).sort(),
		rewardedSpecies: Array.from(known).sort(),
	};
	return { stats, sessionScores };
}

function scoreSession(breakdown: SessionPointsBreakdown, streak: number): JournalSessionPoints {
	const { detection, newSpecies, botd, dawn, total } = breakdown;
	return { detection, newSpecies, botd, dawn, streak, total: total + streak };
}

function samePoints(a: JournalSessionPoints | undefined, b: JournalSessionPoints): boolean {
	return (
		a !== undefined &&
		a.detection === b.detection &&
		a.newSpecies === b.newSpecies &&
		a.botd === b.botd &&
		(a.dawn ?? 0) === (b.dawn ?? 0) &&
		a.streak === b.streak &&
		a.total === b.total
	);
}

// Write each score back to its record where it differs. False if any write failed.
async function writeSessionPoints(
	sessions: readonly JournalSession[],
	scores: ReadonlyMap<SessionId, JournalSessionPoints>,
): Promise<boolean> {
	let allOk = true;
	for (const session of sessions) {
		const points = scores.get(session.id);
		if (!points || samePoints(session.points, points)) continue;
		const ok = await writeJSON(sessionStorageKey(session.id), { ...session, points });
		if (!ok) {
			console.warn('[birdie] journal session points write failed', { id: session.id });
			allOk = false;
		}
	}
	return allOk;
}

function rewardedWith(stats: JournalStats, species: readonly string[]): string[] {
	return stringList([...stats.rewardedSpecies, ...species]);
}

// Recompute all stats and session scores. Runs inside the write queue.
async function recomputeStatsTask(): Promise<void> {
	const sessions = await loadSessionRecords(state.index.sessionIds);
	const { stats, sessionScores } = replaySessions(sessions);
	await writeSessionPoints(sessions, sessionScores);
	const rewardedSpecies = rewardedWith(stats, Object.keys(state.index.lifeList));
	await persistIndex({ ...state.index, stats: { ...stats, rewardedSpecies } });
}

// Stats v1 -> v2: score the saved sessions, keep the totals. Runs inside the write queue.
async function annotateSessionPointsTask(): Promise<void> {
	const sessions = await loadSessionRecords(state.index.sessionIds);
	const ok = await writeSessionPoints(sessions, replaySessions(sessions).sessionScores);
	const stats = state.index.stats;
	// On a failed write the version stays old, so the next launch retries.
	if (!ok || !stats) return;
	await persistIndex({ ...state.index, stats: { ...stats, version: JOURNAL_STATS_VERSION } });
}

export interface CommitOptions {
	/** Day ('YYYY-MM-DD') the bird of the day was heard live, if any. */
	botdDay?: string;
	/** Live draft points to hand over from the draft counter to the persisted total. */
	releaseDraftPoints?: number;
}

function emitStreakEvent(stats: JournalStats, bonus: number, at: number): void {
	if (bonus <= 0) return;
	const length = weekStreak(stats.activeWeeks, at).current;
	emitPointEvent({
		points: bonus,
		reason: 'week-streak',
		label: length >= 2 ? `${length}-week streak` : 'Week streak',
		at,
	});
}

// Merge a finalized session into the index + persist both records.
export function commitSession(session: JournalSession, opts: CommitOptions = {}): Promise<void> {
	return enqueue(async () => {
		const prevIndex = state.index;
		const prevStats = prevIndex.stats ?? emptyJournalStats();
		const alreadySaved = prevIndex.sessionIds.includes(session.id);
		const sessionIds = [session.id, ...prevIndex.sessionIds.filter((id) => id !== session.id)];

		const lifeList: Record<string, JournalLifeListEntry> = { ...prevIndex.lifeList };
		for (const detection of session.detections) {
			const key = detection.scientific_name;
			const existing = lifeList[key];
			if (existing) {
				const sessions = existing.sessions.includes(session.id)
					? existing.sessions
					: [session.id, ...existing.sessions].slice(0, LIFE_LIST_SESSIONS_CAP);
				lifeList[key] = {
					...existing,
					common_name: detection.common_name || existing.common_name,
					localized_common_name: detection.localized_common_name ?? existing.localized_common_name,
					image_url: detection.image_url || existing.image_url,
					taxonomy: detection.taxonomy ?? existing.taxonomy,
					lastDetectedAt: Math.max(existing.lastDetectedAt, detection.lastDetectedAt),
					detectionCount: existing.detectionCount + detection.count,
					bestConfidence: Math.max(existing.bestConfidence, detection.bestConfidence),
					sessions,
					rarity: detection.rarity ?? existing.rarity ?? null,
					botdAt: existing.botdAt ?? (detection.botd ? detection.firstDetectedAt : undefined),
				};
			} else {
				lifeList[key] = {
					scientific_name: key,
					common_name: detection.common_name,
					localized_common_name: detection.localized_common_name,
					image_url: detection.image_url,
					taxonomy: detection.taxonomy,
					firstIdentifiedAt: detection.firstDetectedAt,
					lastDetectedAt: detection.lastDetectedAt,
					detectionCount: detection.count,
					bestConfidence: detection.bestConfidence,
					sessions: [session.id],
					rarity: detection.rarity ?? null,
					botdAt: detection.botd ? detection.firstDetectedAt : undefined,
				};
			}
		}

		let stats = prevStats;
		let streakBonus = 0;
		let points = session.points;
		const rewarded = new Set(rewardedWith(prevStats, Object.keys(prevIndex.lifeList)));
		if (alreadySaved) {
			// Keep the score of the first commit.
			points ??= (await readJSON<JournalSession>(sessionStorageKey(session.id)))?.points;
		} else {
			const breakdown = sessionPoints(session, {
				knownSpecies: rewarded,
				botdHeardDays: new Set(prevStats.botdHeardDays),
				botdDay: opts.botdDay,
				dawnHeardDays: new Set(prevStats.dawnHeardDays),
			});
			const week = isoWeekKey(session.startedAt);
			streakBonus = weekStreakBonus(prevStats.activeWeeks, week);
			points = scoreSession(breakdown, streakBonus);
			stats = {
				// Not bumped here, so a pending migration still runs on the next launch.
				version: prevStats.version,
				totalListenMs: prevStats.totalListenMs + sessionDuration(session),
				sessionCount: prevStats.sessionCount + 1,
				activeWeeks: addWeek(prevStats.activeWeeks, week),
				points: prevStats.points + points.total,
				botdHeardDays: breakdown.botdDay
					? Array.from(new Set([...prevStats.botdHeardDays, breakdown.botdDay])).sort()
					: prevStats.botdHeardDays,
				dawnHeardDays: stringList([...prevStats.dawnHeardDays, ...breakdown.dawnDays]),
				rewardedSpecies: stringList([
					...rewarded,
					...session.detections.map((d) => d.scientific_name),
				]),
			};
		}

		const next: JournalIndex = {
			schemaVersion: JOURNAL_SCHEMA_VERSION,
			sessionIds,
			lifeList,
			stats,
		};

		// Session record first, then index.
		const sessionOk = await writeJSON(sessionStorageKey(session.id), { ...session, points });
		if (!sessionOk) console.warn('[birdie] journal session write failed', { id: session.id });
		await persistIndex(next, opts.releaseDraftPoints ?? 0);
		emitStreakEvent(stats, streakBonus, session.endedAt || Date.now());
	});
}

// A discarded empty session still counts toward listening time and active weeks.
export function recordEmptySession(
	startedAt: number,
	endedAt: number,
	opts: CommitOptions = {},
): Promise<void> {
	return enqueue(async () => {
		const prevIndex = state.index;
		const prevStats = prevIndex.stats ?? emptyJournalStats();
		const week = isoWeekKey(startedAt);
		const streakBonus = weekStreakBonus(prevStats.activeWeeks, week);
		const stats: JournalStats = {
			...prevStats,
			totalListenMs: prevStats.totalListenMs + Math.max(0, endedAt - startedAt),
			activeWeeks: addWeek(prevStats.activeWeeks, week),
			points: prevStats.points + streakBonus,
		};
		await persistIndex({ ...prevIndex, stats }, opts.releaseDraftPoints ?? 0);
		emitStreakEvent(stats, streakBonus, endedAt);
	});
}

// Life-list entry after `removedId` is deleted, or null when no other session has the species.
// `others` are the remaining records that loaded; `unread` the remaining ids that did not.
function lifeListEntryWithout(
	entry: JournalLifeListEntry,
	removedId: SessionId,
	removedCount: number,
	others: readonly JournalSession[],
	unread: ReadonlySet<SessionId>,
): JournalLifeListEntry | null {
	const heard = others.flatMap((session) =>
		session.detections
			.filter((d) => d.scientific_name === entry.scientific_name)
			.map((detection) => ({ id: session.id, detection })),
	);
	const detections = heard.map((h) => h.detection);
	const ids = Array.from(new Set(heard.map((h) => h.id).reverse()));
	const count = detections.reduce((sum, d) => sum + d.count, 0);
	// A capped id list cannot show whether an unread record held this species.
	const capped = entry.sessions.length >= LIFE_LIST_SESSIONS_CAP;
	const unreadIds = entry.sessions.filter((sid) => unread.has(sid));
	if (unreadIds.length > 0 || (capped && unread.size > 0)) {
		// Incomplete picture: only take off what the deleted session added.
		return {
			...entry,
			detectionCount: Math.max(count, entry.detectionCount - removedCount),
			sessions: entry.sessions.filter((sid) => sid !== removedId),
		};
	}
	if (detections.length === 0) return null;
	const botdTimes = detections.filter((d) => d.botd).map((d) => d.firstDetectedAt);
	return {
		...entry,
		firstIdentifiedAt: Math.min(...detections.map((d) => d.firstDetectedAt)),
		lastDetectedAt: Math.max(...detections.map((d) => d.lastDetectedAt)),
		detectionCount: count,
		bestConfidence: Math.max(...detections.map((d) => d.bestConfidence)),
		sessions: ids.slice(0, LIFE_LIST_SESSIONS_CAP),
		botdAt: botdTimes.length > 0 ? Math.min(...botdTimes) : undefined,
	};
}

// Removes the session and its detections from the life list. Points and stats are kept.
export function deleteSession(id: SessionId): Promise<void> {
	return enqueue(async () => {
		if (!state.index.sessionIds.includes(id)) return;
		// Without stats the later backfill would no longer see this session: score it first.
		if (!state.index.stats) await recomputeStatsTask();

		const prev = state.index;
		const prevStats = prev.stats ?? emptyJournalStats();
		const sessionIds = prev.sessionIds.filter((sid) => sid !== id);
		const removed = await readJSON<JournalSession>(sessionStorageKey(id));
		const others = await loadSessionRecords(sessionIds);
		const loadedIds = new Set(others.map((s) => s.id));
		const unread = new Set(sessionIds.filter((sid) => !loadedIds.has(sid)));

		const removedCounts = new Map<string, number>();
		for (const d of removed?.detections ?? []) removedCounts.set(d.scientific_name, d.count);

		const lifeList: Record<string, JournalLifeListEntry> = { ...prev.lifeList };
		for (const [key, entry] of Object.entries(prev.lifeList)) {
			if (!removedCounts.has(key) && !entry.sessions.includes(id)) continue;
			const next = lifeListEntryWithout(entry, id, removedCounts.get(key) ?? 0, others, unread);
			if (next) lifeList[key] = next;
			else delete lifeList[key];
		}

		const stats = {
			...prevStats,
			rewardedSpecies: rewardedWith(prevStats, Object.keys(prev.lifeList)),
		};
		// Keep the record if the index still lists it in storage.
		if (await persistIndex({ ...prev, sessionIds, lifeList, stats })) {
			await removeKey(sessionStorageKey(id));
		}
	});
}

export function clearJournal(): Promise<void> {
	return enqueue(async () => {
		const prev = state.index;
		for (const id of prev.sessionIds) {
			await removeKey(sessionStorageKey(id));
		}
		await persistIndex({ ...EMPTY_JOURNAL_INDEX, lifeList: {}, stats: emptyJournalStats() });
	});
}

// Pure aggregator extracted from store.ts so both the in-memory store and the journal
// session draft compute counts/timestamps identically.
export interface AggregateInput {
	scientific_name: string;
	common_name: string;
	localized_common_name?: string;
	image_url: string;
	taxonomy: import('../net/types').TaxonomyInfo | null;
	confidence: number;
	rarity?: { tier: import('../net/detail-types').RarityTier; localCount90d?: number } | null;
}

export function aggregateSessionDetection(
	existing: JournalSessionDetection | undefined,
	incoming: AggregateInput,
	now: number,
): JournalSessionDetection {
	if (existing) {
		return {
			...existing,
			common_name: incoming.common_name || existing.common_name,
			localized_common_name: incoming.localized_common_name ?? existing.localized_common_name,
			image_url: incoming.image_url || existing.image_url,
			taxonomy: incoming.taxonomy ?? existing.taxonomy,
			count: existing.count + 1,
			lastDetectedAt: now,
			bestConfidence: Math.max(existing.bestConfidence, incoming.confidence),
			rarity: incoming.rarity ?? existing.rarity ?? null,
		};
	}
	return {
		scientific_name: incoming.scientific_name,
		common_name: incoming.common_name,
		localized_common_name: incoming.localized_common_name,
		image_url: incoming.image_url,
		taxonomy: incoming.taxonomy,
		count: 1,
		firstDetectedAt: now,
		lastDetectedAt: now,
		bestConfidence: incoming.confidence,
		rarity: incoming.rarity ?? null,
	};
}
