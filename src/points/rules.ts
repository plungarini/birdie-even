import type { RarityTier } from '../net/detail-types';
import type { JournalSession } from '../journal/types';
import { weekOrdinal } from '../../server/shared/weeks';

export const TIER_POINTS: Readonly<Record<RarityTier, number>> = Object.freeze({
	very_common: 1,
	common: 2,
	uncommon: 5,
	rare: 15,
	legendary: 40,
});

/** Max scored detections of one species within one session. */
export const PER_SPECIES_SESSION_CAP = 5;
export const NEW_SPECIES_BONUS = 10;
export const BOTD_BONUS = 25;
/** Once per local day, for a bird heard in the dawn window. */
export const DAWN_BONUS = BOTD_BONUS;
export const WEEK_STREAK_BONUS = 25;

function pad(n: number): string {
	return n < 10 ? `0${n}` : String(n);
}

/** Local-timezone day key, 'YYYY-MM-DD'. */
export function localDayKey(ts: number): string {
	const d = new Date(ts);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** WEEK_STREAK_BONUS if adding `week` is new and joins an adjacent week (run length >= 2), else 0. */
export function weekStreakBonus(activeWeeksBefore: readonly string[], week: string): number {
	if (activeWeeksBefore.includes(week)) return 0;
	const ord = weekOrdinal(week);
	if (ord === null) return 0;
	for (const w of activeWeeksBefore) {
		const o = weekOrdinal(w);
		if (o === ord - 1 || o === ord + 1) return WEEK_STREAK_BONUS;
	}
	return 0;
}

export function tierOf(rarity: { tier: RarityTier } | null | undefined): RarityTier {
	return rarity?.tier ?? 'common';
}

/**
 * Points for the next detection of a species, given how many detections of it were
 * already scored this session. Returns 0 once the per-session cap is reached.
 */
export function detectionPoints(tier: RarityTier | null | undefined, scoredCount: number): number {
	if (scoredCount >= PER_SPECIES_SESSION_CAP) return 0;
	return TIER_POINTS[tier ?? 'common'] ?? TIER_POINTS.common;
}

export interface SessionPointsContext {
	/** Scientific names already in the life list before this session. */
	knownSpecies: ReadonlySet<string>;
	/** Local days ('YYYY-MM-DD') on which BOTD bonus was already earned. */
	botdHeardDays: ReadonlySet<string>;
	/** Day the BOTD was heard; defaults to local day of the first botd detection. */
	botdDay?: string;
	/** Local days on which the dawn chorus bonus was already earned. */
	dawnHeardDays: ReadonlySet<string>;
}

export interface SessionPointsBreakdown {
	detection: number;
	newSpecies: number;
	botd: number;
	botdDay: string | null;
	dawn: number;
	/** Local days this session heard the dawn chorus. */
	dawnDays: string[];
	total: number;
}

export function sessionPoints(
	session: Pick<JournalSession, 'detections'>,
	ctx: SessionPointsContext,
): SessionPointsBreakdown {
	let detection = 0;
	let newSpecies = 0;
	let botdDay: string | null = null;
	const seen = new Set<string>();
	const dawnDays = new Set<string>();
	for (const d of session.detections) {
		if (seen.has(d.scientific_name)) continue;
		seen.add(d.scientific_name);
		if (d.dawnDay) dawnDays.add(d.dawnDay);
		const tier = tierOf(d.rarity);
		const scored = Math.min(d.count, PER_SPECIES_SESSION_CAP);
		for (let i = 0; i < scored; i += 1) detection += detectionPoints(tier, i);
		if (!ctx.knownSpecies.has(d.scientific_name)) newSpecies += NEW_SPECIES_BONUS;
		if (d.botd && botdDay === null) botdDay = ctx.botdDay ?? localDayKey(d.firstDetectedAt);
	}
	const botd = botdDay !== null && !ctx.botdHeardDays.has(botdDay) ? BOTD_BONUS : 0;
	const dawn = DAWN_BONUS * [...dawnDays].filter((day) => !ctx.dawnHeardDays.has(day)).length;
	const total = detection + newSpecies + botd + dawn;
	return { detection, newSpecies, botd, botdDay, dawn, dawnDays: [...dawnDays].sort(), total };
}
