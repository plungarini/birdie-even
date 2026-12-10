// Frozen copy of the bird-of-the-day schedule as it was before the sparse-cell fix (two halves,
// no top-up). It is only a reference for scripts/botd-invariants.ts and scripts/botd-eval.ts:
// healthy pools must keep getting exactly the birds this returns. Do not "improve" it, and do not
// import it from the app or the worker. Constants are inlined on purpose, so that retuning
// server/shared/botd.ts cannot silently move the reference.
import { resolveBotdConfig } from '../server/shared/botd-config';
import { cycleOf, type Cell, type Pool, type PoolBird } from '../server/shared/botd';

const CYCLE_DAYS = 31;
const MIN_VOCAL = 0.35;
const FINDABLE_SHARE = 0.7;
// Only cycleOf needs a config; its cycle length is pinned to the value inlined here.
const CYCLE_CONFIG = resolveBotdConfig({ cycleDays: CYCLE_DAYS });

function hash(text: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return (h ^ (h >>> 16)) >>> 0;
}

const uniform = (text: string) => (hash(text) + 0.5) / 2 ** 32;

/** The even/odd half a bird belongs to in a cell (same hash as the current code). */
export const legacyHalf = (cell: Cell, bird: PoolBird) => hash(`${cell.lat},${cell.lng}|${bird.name}`) & 1;

export function legacyOrderForDay(
	cell: Cell,
	date: string,
	pool: Pool,
	recognised: (bird: PoolBird) => boolean,
): PoolBird[] {
	const cycle = cycleOf(date, CYCLE_CONFIG);
	const cellId = `${cell.lat},${cell.lng}`;
	const known = pool.birds.filter(recognised);
	const maxCount = known[0]?.count ?? 1;
	const maxSounds = Math.max(1, ...known.map((b) => b.sounds));
	const everyday = known[Math.floor(known.length * 0.08)]?.count ?? maxCount;

	const half = known.filter((b) => (hash(`${cellId}|${b.name}`) & 1) === (cycle.index & 1));
	const weight = (b: PoolBird) =>
		b.vocal ** 2 *
		(0.5 + 0.5 * (Math.log1p(b.sounds) / Math.log1p(maxSounds))) *
		(Math.log1p(b.count) / Math.log1p(maxCount)) ** 2 *
		(b.count > everyday ? 0.5 : 1);
	const drawn = (list: PoolBird[]) =>
		list
			.map((b) => [Math.log(uniform(`${cycle.index}|${cellId}|${b.name}`)) / weight(b), b] as const)
			.sort((a, b) => b[0] - a[0])
			.map(([, b]) => b);
	const listenable = half.filter((b) => b.vocal >= MIN_VOCAL);
	const findable = listenable.slice(0, Math.max(CYCLE_DAYS, Math.ceil(listenable.length * FINDABLE_SHARE)));
	const taken = new Set(findable);
	const ranked = [...drawn(findable), ...drawn(half.filter((b) => !taken.has(b)))];
	const chosen = ranked
		.slice(0, CYCLE_DAYS)
		.map((b) => [hash(`order|${cycle.index}|${cellId}|${b.name}`), b] as const)
		.sort((a, b) => a[0] - b[0])
		.map(([, b]) => b);
	if (chosen.length === 0) return rotate(known.length ? known : pool.birds, cycle.position);
	const day = rotate(chosen, cycle.position);
	return [day[0], ...rotate(ranked.slice(CYCLE_DAYS), cycle.position), ...day.slice(1)];
}

function rotate<T>(list: T[], by: number): T[] {
	if (list.length === 0) return list;
	const at = by % list.length;
	return list.slice(at).concat(list.slice(0, at));
}
