// Rarity tiers from the BirdNET area model: how likely a species is at a place in a given week.
import type { RarityTier } from '../types';

/** Lowest probability of each tier; below `rare` (or not listed at all) a species is legendary. */
export const RARITY_THRESHOLDS = {
	very_common: 0.5,
	common: 0.25,
	uncommon: 0.1,
	rare: 0.03,
} as const;

/** `probability` is undefined for a species the area model does not list. */
export function tierFromProbability(probability: number | undefined): RarityTier {
	const p = probability ?? 0;
	if (p >= RARITY_THRESHOLDS.very_common) return 'very_common';
	if (p >= RARITY_THRESHOLDS.common) return 'common';
	if (p >= RARITY_THRESHOLDS.uncommon) return 'uncommon';
	if (p >= RARITY_THRESHOLDS.rare) return 'rare';
	return 'legendary';
}
