// Offline checks of the bird-of-the-day schedule (server/shared/botd.ts orderForDay) on synthetic
// pools: no network, no cache, deterministic. Exits non-zero when an invariant fails.
//
//   npm run botd:check
//
// Invariants, for pools of 5..400 birds with mixed vocal scores, several cells and 200 days:
//   1. determinism: the same input gives the same candidate list, also from a copy of the pool
//   2. no bird twice inside one cycle whenever the pool holds at least CYCLE_DAYS birds
//   3. a cell whose two halves can each fill a cycle keeps the previous algorithm's output exactly
//      (every candidate, not only the pick) and never repeats a bird within CYCLE_DAYS + 1 days
//   4. a pool of fewer than CYCLE_DAYS birds uses every bird, once per n days (the longest gap
//      that many birds allow)
//   5. a sparse cell (a half too small) never repeats a bird inside a cycle, and reports its
//      minimal gap, which has to stay above MIN_SPARSE_GAP
//   6. in a sparse cell a stand-in (the candidate after the day's own bird, used when that one has no
//      photo) is never a bird the cycle already shows, and a photo failure every 11th day does
//      not bring a bird back sooner than MIN_STAND_IN_GAP days
import { cycleOf, orderForDay, snapToCell, type Cell, type Pool, type PoolBird } from '../server/shared/botd';
import { resolveBotdConfig } from '../server/shared/botd-config';
import { legacyHalf, legacyOrderForDay } from './botd-legacy';

// The default config: the legacy reference is frozen at those values, so check 3 needs them.
const cfg = resolveBotdConfig();
const CYCLE_DAYS = cfg.cycleDays;
const SIZES = [5, 20, 31, 45, 62, 120, 400];
const CELLS: Cell[] = [snapToCell(45.46, 9.19, cfg), snapToCell(64.15, -21.94, cfg), snapToCell(-1.29, 36.82, cfg), snapToCell(0.1, -0.2, cfg)];
const START = '2026-12-10';
const DAYS = 200;
/** A sparse cell shares birds between neighbouring cycles: they sit CYCLE_DAYS apart give or take a rank difference (22 at worst here). */
const MIN_SPARSE_GAP = 20;
/** Stand-ins (see orderForDay) are rare, and two photo failures in one cycle can share one, so the bound is looser. */
const MIN_STAND_IN_GAP = 10;

// --- synthetic pools -------------------------------------------------------------------------
type Variant = 'mixed' | 'quiet' | 'vocal';
const VARIANTS: Variant[] = ['mixed', 'quiet', 'vocal'];
const LISTENABLE_SCORES = [1, 1, 1, 0.9, 0.8, 0.6, 0.5, 0.35];
const QUIET_SCORE = 0.2;

function rng(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function syntheticPool(size: number, variant: Variant): Pool {
	const random = rng(size * 7919 + VARIANTS.indexOf(variant));
	const listenableShare = variant === 'vocal' ? 1 : variant === 'mixed' ? 0.65 : 0.2;
	const birds: PoolBird[] = [];
	for (let i = 0; i < size; i += 1) {
		const listenable = random() < listenableShare;
		birds.push({
			id: i + 1,
			name: `Genus${i} species${i}`,
			common: `Bird ${i}`,
			count: Math.max(3, Math.round(2000 / (i + 1))),
			sounds: Math.floor(random() * 40),
			vocal: listenable ? LISTENABLE_SCORES[Math.floor(random() * LISTENABLE_SCORES.length)] : QUIET_SCORE,
			photo: null,
		});
	}
	return { radius: 50, birds };
}

// --- helpers ---------------------------------------------------------------------------------
const addDays = (date: string, n: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const dates = Array.from({ length: DAYS }, (_, i) => addDays(START, i));
const recognised = () => true;

type Schedule = (cell: Cell, date: string, pool: Pool, ok: () => boolean) => PoolBird[];

const orderNow: Schedule = (cell, date, pool, ok) => orderForDay(cell, date, pool, ok, cfg);

function picks(schedule: Schedule, cell: Cell, pool: Pool): string[] {
	return dates.map((d) => schedule(cell, d, pool, recognised)[0].name);
}

function duplicatesInCycles(names: string[]): number {
	const seen = new Map<number, Set<string>>();
	let duplicates = 0;
	names.forEach((name, i) => {
		const cycle = cycleOf(dates[i], cfg).index;
		const set = seen.get(cycle) ?? new Set<string>();
		if (set.has(name)) duplicates += 1;
		set.add(name);
		seen.set(cycle, set);
	});
	return duplicates;
}

function minGap(names: string[]): number {
	const last = new Map<string, number>();
	let gap = Infinity;
	names.forEach((name, i) => {
		const prev = last.get(name);
		if (prev !== undefined) gap = Math.min(gap, i - prev);
		last.set(name, i);
	});
	return gap;
}

function balanced(cell: Cell, pool: Pool): boolean {
	const listenable = [0, 0];
	for (const b of pool.birds) if (b.vocal >= cfg.minVocal) listenable[legacyHalf(cell, b)] += 1;
	return listenable.every((n) => n >= CYCLE_DAYS);
}

const same = (a: PoolBird[], b: PoolBird[]) => a.length === b.length && a.every((x, i) => x.name === b[i].name);

// --- run -------------------------------------------------------------------------------------
const failures: string[] = [];
const fail = (what: string) => failures.push(what);
const rows: string[][] = [];
const standInGaps: number[] = [];
let identical = 0;
let compared = 0;

for (const size of SIZES) {
	for (const variant of VARIANTS) {
		const pool = syntheticPool(size, variant);
		const copy = JSON.parse(JSON.stringify(pool)) as Pool;
		for (const cell of CELLS) {
			const label = `${size} ${variant} @${cell.lat},${cell.lng}`;

			// 1. determinism
			for (const d of dates) {
				if (!same(orderNow(cell, d, pool, recognised), orderNow(cell, d, copy, recognised))) {
					fail(`${label}: not deterministic on ${d}`);
					break;
				}
			}

			const now = picks(orderNow, cell, pool);
			const before = picks(legacyOrderForDay, cell, pool);
			const dupsNow = duplicatesInCycles(now);
			const dupsBefore = duplicatesInCycles(before);
			const gapNow = minGap(now);
			const gapBefore = minGap(before);
			const isBalanced = balanced(cell, pool);

			// 2. distinct inside a cycle
			if (size >= CYCLE_DAYS && dupsNow > 0) fail(`${label}: ${dupsNow} bird(s) twice inside a cycle`);

			let kind = 'sparse';
			if (size < CYCLE_DAYS) {
				// 4. a short pool: every bird, once per n days
				kind = 'short';
				if (new Set(now).size !== size) fail(`${label}: ${new Set(now).size} of ${size} birds used`);
				if (gapNow !== size && size > 1) fail(`${label}: gap ${gapNow}, expected ${size}`);
			} else if (isBalanced) {
				// 3. healthy cells: the previous algorithm's output, exactly
				kind = 'balanced';
				for (const d of dates) {
					compared += 1;
					if (same(orderNow(cell, d, pool, recognised), legacyOrderForDay(cell, d, pool, recognised))) identical += 1;
					else fail(`${label}: differs from the previous algorithm on ${d}`);
				}
				if (gapNow < CYCLE_DAYS + 1) fail(`${label}: bird back after ${gapNow} days (< ${CYCLE_DAYS + 1})`);
			} else if (gapNow < MIN_SPARSE_GAP) {
				// 5. sparse cells
				fail(`${label}: sparse cell repeats a bird after ${gapNow} days (< ${MIN_SPARSE_GAP})`);
			}

			// 6. stand-ins of a sparse cell (a balanced cell's stand-ins are the previous algorithm's, checked by 3)
			if (!isBalanced && size > CYCLE_DAYS) {
				const standIns = dates.map((d) => orderNow(cell, d, pool, recognised)[1].name);
				const rosterOf = new Map<number, Set<string>>();
				dates.forEach((d, i) => {
					const c = cycleOf(d, cfg).index;
					rosterOf.set(c, (rosterOf.get(c) ?? new Set<string>()).add(now[i]));
				});
				// Only a complete cycle shows its whole roster inside the window.
				const bad = dates.findIndex((d, i) => {
					const c = cycleOf(d, cfg);
					return rosterOf.get(c.index)!.size === CYCLE_DAYS && rosterOf.get(c.index)!.has(standIns[i]);
				});
				if (bad >= 0) fail(`${label}: stand-in on ${dates[bad]} is already in that cycle`);
				const mixed = now.map((name, i) => (i % 11 === 3 ? standIns[i] : name));
				const standInGap = minGap(mixed);
				standInGaps.push(standInGap);
				if (standInGap < MIN_STAND_IN_GAP) fail(`${label}: with a photo failure every 11th day a bird returns after ${standInGap} days (< ${MIN_STAND_IN_GAP})`);
			}

			// Quality: a sparse cell prefers listenable birds (share of picks with vocal >= minVocal).
			const vocalOf = new Map(pool.birds.map((b) => [b.name, b.vocal]));
			const share = (names: string[]) => names.filter((n) => (vocalOf.get(n) ?? 0) >= cfg.minVocal).length / names.length;
			rows.push([
				String(size),
				variant,
				`${cell.lat},${cell.lng}`,
				kind,
				`${dupsNow}/${dupsBefore}`,
				`${gapNow === Infinity ? '-' : gapNow}/${gapBefore === Infinity ? '-' : gapBefore}`,
				`${Math.round(share(now) * 100)}%/${Math.round(share(before) * 100)}%`,
			]);
		}
	}
}

// --- report ----------------------------------------------------------------------------------
const head = ['birds', 'vocal', 'cell', 'kind', 'dups in cycle new/old', 'min gap new/old', 'listenable picks new/old'];
const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ');
console.log(line(head));
console.log(line(head.map((h) => '-'.repeat(h.length))));
for (const r of rows) console.log(line(r));

const sparse = rows.filter((r) => r[3] === 'sparse');
const gaps = sparse.map((r) => Number(r[5].split('/')[0])).filter((g) => Number.isFinite(g));
console.log(
	`\n${rows.length} cases, ${DAYS} days each. Balanced cells identical to the previous algorithm: ${identical}/${compared} days.`,
);
console.log(
	`Sparse cells: ${sparse.length}, smallest repeat gap ${gaps.length ? Math.min(...gaps) : '-'} days, ` +
		`${sparse.filter((r) => r[4].startsWith('0/')).length} without a repeat inside a cycle ` +
		`(previous algorithm: ${sparse.filter((r) => r[4].endsWith('/0')).length}).`,
);

console.log(`Sparse cells with a photo failure every 11th day (stand-in used): smallest repeat gap ${Math.min(...standInGaps)} days.`);

if (failures.length) {
	console.error(`\nFAILED (${failures.length}):`);
	for (const f of failures.slice(0, 40)) console.error(`  - ${f}`);
	process.exit(1);
}
console.log('\nRESULT: PASS');
