import type { EnrichedDetection } from '../net/types';
import { getBirdiePreferences } from '../preferences';
import { getBotd } from '../points/botd';
import { isInDawnWindow } from '../points/dawn';
import { addDraftPoints, emitPointEvent, releaseDraftPoints } from '../points/events';
import {
	BOTD_BONUS,
	DAWN_BONUS,
	NEW_SPECIES_BONUS,
	PER_SPECIES_SESSION_CAP,
	detectionPoints,
	localDayKey,
	tierOf,
} from '../points/rules';
import { requestCurrentLocation } from './geolocation';
import {
	aggregateSessionDetection,
	commitSession,
	getJournalIndex,
	recordEmptySession,
} from './repository';
import {
	JOURNAL_SCHEMA_VERSION,
	type JournalLocation,
	type JournalSession,
	type JournalSessionDetection,
	type LocationStatus,
	type SessionId,
} from './types';

interface SessionDraft {
	id: SessionId;
	startedAt: number;
	location: JournalLocation | null;
	locationStatus: LocationStatus;
	detectionsByKey: Map<string, JournalSessionDetection>;
	/** Points emitted live for this draft (handed over to stats at commit). */
	points: number;
	/** Local days on which the BOTD bonus was already awarded in this draft. */
	botdAwardedDays: Set<string>;
	/** Day the BOTD was heard in this draft, for commit. */
	botdDay: string | null;
	/** Local days on which the dawn chorus bonus was already awarded in this draft. */
	dawnAwardedDays: Set<string>;
}

let draft: SessionDraft | null = null;
let newlyAddedKeys = new Set<string>();

function newSessionId(): SessionId {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function beginSession(): SessionId {
	const id = newSessionId();
	draft = {
		id,
		startedAt: Date.now(),
		location: null,
		locationStatus: 'pending',
		detectionsByKey: new Map(),
		points: 0,
		botdAwardedDays: new Set(),
		botdDay: null,
		dawnAwardedDays: new Set(),
	};
	newlyAddedKeys = new Set();

	// Non-blocking location fix.
	void requestCurrentLocation().then((result) => {
		if (!draft || draft.id !== id) return;
		draft.location = result.location;
		draft.locationStatus = result.status;
	});

	return id;
}

export function isSessionActive(): boolean {
	return draft !== null;
}

/** True when the live (not yet saved) session has heard this species. */
export function isInSessionDraft(scientificName: string): boolean {
	return draft?.detectionsByKey.has(scientificName) ?? false;
}

export interface RecordResult {
	newSpeciesKeys: string[]; // species seen for the first time in lifetime by this batch
}

export function recordDetections(detections: EnrichedDetection[]): RecordResult {
	if (!draft) return { newSpeciesKeys: [] };
	const now = Date.now();
	const { lifeList, stats } = getJournalIndex();
	// Deleting a session can drop a species from the life list; its bonus stays paid.
	const rewarded = new Set(stats?.rewardedSpecies);
	const newKeys: string[] = [];
	const atDawn = isInDawnWindow(now, getBirdiePreferences());

	// Dedupe per-clip by best confidence (mirrors store.ts logic).
	const perClip = new Map<string, EnrichedDetection>();
	for (const d of detections) {
		const prev = perClip.get(d.scientific_name);
		if (!prev || d.confidence > prev.confidence) perClip.set(d.scientific_name, d);
	}

	for (const d of perClip.values()) {
		const key = d.scientific_name;
		const existingDraft = draft.detectionsByKey.get(key);
		const merged = aggregateSessionDetection(existingDraft, d, now);
		draft.detectionsByKey.set(key, merged);
		const label = merged.localized_common_name || merged.common_name || key;
		const award = (points: number, reason: 'detection' | 'new-species' | 'botd' | 'dawn'): void => {
			if (!draft || points <= 0) return;
			draft.points += points;
			addDraftPoints(points);
			emitPointEvent({ points, reason, label, at: now });
		};

		// Per-detection points, capped per species per session.
		const scoredBefore = Math.min(existingDraft?.count ?? 0, PER_SPECIES_SESSION_CAP);
		award(detectionPoints(tierOf(merged.rarity), scoredBefore), 'detection');

		// Bird of the day: first time today the user hears it.
		const botd = getBotd();
		const today = localDayKey(now);
		if (botd && botd.day === today && botd.scientificName === key) {
			merged.botd = true;
			draft.botdDay = today;
			const heardBefore = (getJournalIndex().stats?.botdHeardDays ?? []).includes(today);
			if (!heardBefore && !draft.botdAwardedDays.has(today)) {
				draft.botdAwardedDays.add(today);
				award(BOTD_BONUS, 'botd');
			}
		}

		// Dawn chorus: first time today a bird is heard around sunrise at the saved place.
		if (atDawn) {
			const today = localDayKey(now);
			merged.dawnDay ??= today;
			const heardBefore = (getJournalIndex().stats?.dawnHeardDays ?? []).includes(today);
			if (!heardBefore && !draft.dawnAwardedDays.has(today)) {
				draft.dawnAwardedDays.add(today);
				award(DAWN_BONUS, 'dawn');
			}
		}

		const seenInLifeList = Boolean(lifeList[key]);
		const seenAlreadyInDraft = existingDraft !== undefined;
		const lifetimeNew = !seenInLifeList && !seenAlreadyInDraft && !newlyAddedKeys.has(key);
		if (lifetimeNew) {
			newKeys.push(key);
			newlyAddedKeys.add(key);
			if (!rewarded.has(key)) award(NEW_SPECIES_BONUS, 'new-species');
		}
	}

	return { newSpeciesKeys: newKeys };
}

export async function endSession(): Promise<JournalSession | null> {
	if (!draft) return null;
	const active = draft;
	draft = null;
	const endedAt = Date.now();

	const detections = Array.from(active.detectionsByKey.values()).sort(
		(a, b) => b.lastDetectedAt - a.lastDetectedAt,
	);

	const keepEmpty = getBirdiePreferences().keepEmptySessions;
	if (detections.length === 0 && !keepEmpty) {
		// Session is not saved, but listening time and the active week still count.
		await recordEmptySession(active.startedAt, endedAt, { releaseDraftPoints: active.points });
		return null;
	}

	const session: JournalSession = {
		id: active.id,
		startedAt: active.startedAt,
		endedAt,
		location: active.location,
		locationStatus: active.locationStatus,
		detections,
		schemaVersion: JOURNAL_SCHEMA_VERSION,
	};

	try {
		await commitSession(session, {
			botdDay: active.botdDay ?? undefined,
			releaseDraftPoints: active.points,
		});
	} catch (err) {
		releaseDraftPoints(active.points);
		throw err;
	}
	return session;
}

// For previews/diagnostics: peek at draft without committing.
export function peekDraftDetectionCount(): number {
	return draft ? draft.detectionsByKey.size : 0;
}
