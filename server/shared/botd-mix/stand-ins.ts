// Who takes a day's place when its bird has no free photo.
import { seededOrder } from './seeded';
import type { TierPools } from './tiers';
import type { MixBird, Tier } from './types';

const NEAREST: Record<Tier, readonly Tier[]> = {
	everyday: ['everyday', 'challenge', 'long'],
	challenge: ['challenge', 'everyday', 'long'],
	long: ['long', 'challenge', 'everyday'],
};

/**
 * Same tier first, then the neighbouring ones. In each tier: birds the month does not use (and the
 * previous month did not just show), then the month's other birds, the farthest from this day first.
 */
export function standIns(pools: TierPools, days: MixBird[], day: number, recent: MixBird[], seed: string): MixBird[] {
	const own = days[day];
	const recentNames = new Set(recent.map((b) => b.name));
	const distance = (bird: MixBird) =>
		days.reduce((near, b, i) => (b.name === bird.name ? Math.min(near, Math.abs(i - day)) : near), Infinity);
	const rank = (bird: MixBird) => {
		const used = distance(bird);
		if (used !== Infinity) return -used;
		return recentNames.has(bird.name) ? -days.length : -Number.MAX_SAFE_INTEGER;
	};
	return NEAREST[own.tier].flatMap((tier) =>
		seededOrder(pools[tier], `${seed}|${day}`)
			.filter((b) => b.name !== own.name)
			.sort((a, b) => rank(a) - rank(b)),
	);
}
