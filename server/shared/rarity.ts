// Rarity tiers from the number of nearby observations, shared by the app and the worker.
import type { RarityTier } from '../types';

export const RARITY_THRESHOLDS = {
	legendary: 0,
	rare: 5,
	uncommon: 30,
	common: 150,
} as const;

export function tierFromCount(count: number): RarityTier {
	if (count <= RARITY_THRESHOLDS.legendary) return 'legendary';
	if (count <= RARITY_THRESHOLDS.rare) return 'rare';
	if (count <= RARITY_THRESHOLDS.uncommon) return 'uncommon';
	if (count <= RARITY_THRESHOLDS.common) return 'common';
	return 'very_common';
}
