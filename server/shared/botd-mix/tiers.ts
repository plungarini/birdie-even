// The birds worth listening for, sorted into tiers by how likely they are here.
import { GENUS_ORDER } from '../bird-orders.gen';
import { VOCAL_BY_ORDER } from '../botd-taxonomy';
import { isFeral } from '../feral';
import type { AreaSpecies, MixBird, MixConfig, Tier } from './types';

export type TierPools = Record<Tier, MixBird[]>;

export function vocalOfName(scientificName: string, cfg: MixConfig): number {
	const order = GENUS_ORDER[scientificName.split(' ')[0]];
	return VOCAL_BY_ORDER[order] ?? cfg.defaultVocal;
}

function tierOf(probability: number, cfg: MixConfig): Tier | null {
	if (probability >= cfg.thresholds.everyday) return 'everyday';
	if (probability >= cfg.thresholds.challenge) return 'challenge';
	return probability >= cfg.thresholds.long ? 'long' : null;
}

export function tierPools(species: readonly AreaSpecies[], cfg: MixConfig): TierPools {
	const pools: TierPools = { everyday: [], challenge: [], long: [] };
	const seen = new Set<string>();
	for (const [name, common, probability] of species) {
		const tier = tierOf(probability, cfg);
		if (!tier || seen.has(name) || isFeral(name, 1, 0) || vocalOfName(name, cfg) < cfg.minVocal) continue;
		seen.add(name);
		pools[tier].push({ name, common, probability, tier });
	}
	return pools;
}
