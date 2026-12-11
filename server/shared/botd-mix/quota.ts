// How many birds of each tier a month takes, and which ones.
import { hash, seededOrder } from './seeded';
import type { TierPools } from './tiers';
import type { MixBird, MixConfig, Tier } from './types';

// A tier that is too small is filled from these, in order: long shots last.
const FILL_ORDER: readonly Tier[] = ['challenge', 'everyday', 'long'];

export function quotas(pools: TierPools, days: number, seed: string, cfg: MixConfig): Record<Tier, number> {
	const [min, max] = cfg.longShots;
	const long = min + (hash(`${seed}|long`) % (max - min + 1));
	const everyday = Math.round(days * cfg.everydayShare);
	const want: Record<Tier, number> = { everyday, long, challenge: days - everyday - long };
	const take = { ...want };
	for (const tier of FILL_ORDER) take[tier] = Math.min(want[tier], pools[tier].length);
	let missing = days - take.everyday - take.challenge - take.long;
	for (const tier of FILL_ORDER) {
		const extra = Math.min(missing, pools[tier].length - take[tier]);
		take[tier] += extra;
		missing -= extra;
	}
	return take;
}

/** The month's distinct birds: at most one per day, all of them when fewer are known. */
export function monthBirds(pools: TierPools, days: number, seed: string, cfg: MixConfig): MixBird[] {
	const take = quotas(pools, days, seed, cfg);
	return FILL_ORDER.flatMap((tier) => seededOrder(pools[tier], `${seed}|pick`).slice(0, take[tier]));
}
