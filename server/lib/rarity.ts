import { tierFromCount } from '../shared/rarity';
import type { RarityTier } from '../types';
import type { InatObservationsResult } from './inaturalist';

export interface RarityResult {
	tier: RarityTier;
	localCount90d: number;
}

export function computeRarityFromObservations(
	observations: InatObservationsResult | null,
): RarityResult | null {
	if (!observations) return null;
	const count = observations.total_results;
	return { tier: tierFromCount(count), localCount90d: count };
}
