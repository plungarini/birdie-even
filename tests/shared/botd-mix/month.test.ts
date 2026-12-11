import { describe, expect, it } from 'vitest';
import { datesOf, seasonWeek } from '../../../server/shared/botd-mix';
import { MONTHS, picks, plan, pool } from './fixtures';

const species = pool(40, 60, 20);

function longestRun(tiers: string[]): number {
	let best = 0;
	let run = 0;
	tiers.forEach((t, i) => {
		run = t === tiers[i - 1] ? run + 1 : 1;
		best = Math.max(best, run);
	});
	return best;
}

describe('planMonth', () => {
	it('covers every day of the month', () => {
		expect(plan('2028-02', species).map((d) => d.date)).toEqual(datesOf('2028-02'));
		expect(datesOf('2028-02')).toHaveLength(29);
	});

	it('is deterministic, whatever the input order', () => {
		const first = plan('2026-12', species, { previousSpecies: species });
		expect(plan('2026-12', [...species].reverse(), { previousSpecies: species })).toEqual(first);
	});

	it('differs between months and cells', () => {
		const names = (days: ReturnType<typeof plan>) => picks(days).map((b) => b.name);
		const base = names(plan('2026-12', species));
		expect(names(plan('2026-10', species))).not.toEqual(base);
		expect(names(plan('2026-12', species, { cell: { lat: 64, lng: -22 } }))).not.toEqual(base);
	});

	it('mixes 40% everyday, 1 or 2 long shots and challenges for the rest', () => {
		const longs = new Set<number>();
		for (const month of MONTHS) {
			const tiers = picks(plan(month, species)).map((b) => b.tier);
			const count = (t: string) => tiers.filter((x) => x === t).length;
			expect(count('everyday')).toBe(Math.round(tiers.length * 0.4));
			expect([1, 2]).toContain(count('long'));
			expect(count('challenge')).toBe(tiers.length - count('everyday') - count('long'));
			longs.add(count('long'));
		}
		expect(longs.size).toBe(2);
	});

	it('keeps long shots apart and tier runs short', () => {
		for (const month of MONTHS) {
			const tiers = picks(plan(month, species, { previousSpecies: species })).map((b) => b.tier);
			expect(tiers.some((t, i) => t === 'long' && tiers[i - 1] === 'long')).toBe(false);
			expect(longestRun(tiers)).toBeLessThanOrEqual(4);
		}
	});

	it('offers no bird twice in a month', () => {
		for (const month of MONTHS) {
			const names = picks(plan(month, species)).map((b) => b.name);
			expect(new Set(names).size).toBe(names.length);
		}
	});

	it('gives same-tier stand-ins first', () => {
		for (const day of plan('2026-12', species)) {
			const [own, next] = day.candidates;
			expect(next.tier).toBe(own.tier);
			expect(new Set(day.candidates.map((b) => b.name)).size).toBe(day.candidates.length);
		}
	});

	it('takes the season from the middle of the month', () => {
		expect([1, 12].map(seasonWeek)).toEqual([2, 46]);
	});
});
