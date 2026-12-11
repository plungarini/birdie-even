// Lays the month's birds over its days: seeded shuffles scored by the rules they break.
import { seededOrder } from './seeded';
import type { MixBird, MixConfig } from './types';

/**
 * 0 when every rule holds. `before` is the end of the previous month. Fewer birds than days means
 * repeats, which should then be as far apart as the number of birds allows.
 */
export function penalty(days: MixBird[], before: MixBird[], birds: number, cfg: MixConfig): number {
	const line = [...before, ...days];
	const apart = Math.min(birds, cfg.gapDays + 1);
	let score = 0;
	let run = 0;
	line.forEach((bird, i) => {
		const last = line[i - 1];
		run = last?.tier === bird.tier ? run + 1 : 1;
		if (i < before.length) return;
		if (bird.tier === 'long' && last?.tier === 'long') score += 100;
		if (run > cfg.maxRun) score += 1;
		for (let j = Math.max(0, i - cfg.gapDays); j < i; j += 1) {
			if (line[j].name !== bird.name) continue;
			if (j < before.length) score += 50;
			else if (i - j < apart) score += 20;
		}
	});
	return score;
}

/** The month on its own, without a look at its neighbours. */
export function arrange(birds: MixBird[], length: number, seed: string, cfg: MixConfig): MixBird[] {
	let best: MixBird[] = [];
	let bestScore = Infinity;
	for (let attempt = 0; attempt < cfg.attempts && bestScore > 0 && birds.length; attempt += 1) {
		const order = seededOrder(birds, `${seed}|order|${attempt}`);
		const days = Array.from({ length }, (_, i) => order[i % order.length]);
		const score = penalty(days, [], birds.length, cfg);
		if (score < bestScore) [best, bestScore] = [days, score];
	}
	return best;
}

/**
 * Swaps days until the month fits the end of the previous one. The last gapDays days never move,
 * so the next month can compute this month's end without knowing about the month before.
 */
export function joinTo(days: MixBird[], before: MixBird[], birds: number, cfg: MixConfig): MixBird[] {
	const out = [...days];
	const movable = out.length - cfg.gapDays;
	let score = penalty(out, before, birds, cfg);
	let improved = true;
	while (score > 0 && improved) {
		improved = false;
		for (let i = 0; i < movable; i += 1) {
			for (let j = i + 1; j < movable; j += 1) {
				[out[i], out[j]] = [out[j], out[i]];
				const next = penalty(out, before, birds, cfg);
				if (next < score) [score, improved] = [next, true];
				else [out[i], out[j]] = [out[j], out[i]];
			}
		}
	}
	return out;
}
