import type { Cell } from '../botd';

/** One species of the area model: scientific name, English name, probability 0..1. */
export type AreaSpecies = readonly [string, string, number];

export type Tier = 'everyday' | 'challenge' | 'long';

export interface MixBird {
	name: string;
	common: string;
	probability: number;
	tier: Tier;
}

export interface MixDay {
	date: string; // YYYY-MM-DD
	/** The day's bird first, then stand-ins (for a bird without a free photo). */
	candidates: MixBird[];
}

export interface MixConfig {
	/** Lowest probability of each tier; below `long` a species is not offered. */
	thresholds: Record<Tier, number>;
	/** Share of the days given to everyday birds; challenges take the rest, less the long shots. */
	everydayShare: number;
	/** Fewest and most long shots in a month. */
	longShots: readonly [number, number];
	/** Most days running of one tier. */
	maxRun: number;
	/** A bird does not return within this many days across a month boundary. */
	gapDays: number;
	minVocal: number;
	defaultVocal: number;
	/** Seeded shuffles tried before the best one is kept. */
	attempts: number;
}

export interface MonthInput {
	cell: Cell;
	month: string; // YYYY-MM
	/** Species of this month's season week (see seasonWeek). */
	species: readonly AreaSpecies[];
	/** Species of the previous month's season week. Without it the month boundary is not protected. */
	previousSpecies?: readonly AreaSpecies[];
}
