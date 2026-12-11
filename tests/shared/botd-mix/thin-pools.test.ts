import { describe, expect, it } from 'vitest';
import { picks, plan, pool } from './fixtures';

const counts = (names: string[]) => {
	const out = new Map<string, number>();
	for (const n of names) out.set(n, (out.get(n) ?? 0) + 1);
	return [...out.values()];
};
const tiers = (days: ReturnType<typeof plan>, tier: string) => picks(days).filter((b) => b.tier === tier).length;

describe('thin pools', () => {
	it('fills a short everyday tier with challenges, not long shots', () => {
		const days = plan('2026-12', pool(3, 60, 20));
		expect(tiers(days, 'everyday')).toBe(3);
		expect(tiers(days, 'long')).toBeLessThanOrEqual(2);
	});

	it('uses long shots only when the other tiers run out', () => {
		const days = plan('2026-12', pool(8, 10, 40));
		expect([tiers(days, 'everyday'), tiers(days, 'challenge'), tiers(days, 'long')]).toEqual([8, 10, 13]);
	});

	it('cycles evenly through fewer birds than days, as far apart as possible', () => {
		const names = picks(plan('2026-12', pool(3, 4, 0))).map((b) => b.name);
		expect(new Set(names).size).toBe(7);
		expect(Math.max(...counts(names)) - Math.min(...counts(names))).toBeLessThanOrEqual(1);
		names.forEach((n, i) => expect(names.slice(Math.max(0, i - 6), i)).not.toContain(n));
	});

	it('returns nothing without a listenable bird', () => {
		expect(plan('2026-12', [['Anas platyrhynchos', 'Mallard', 0.9]])).toEqual([]);
	});

	it('leaves out feral, quiet, unlikely and non-bird entries, keeps owls', () => {
		const days = plan('2026-12', [
			['Columba livia', 'Rock Pigeon', 0.9],
			['Anas platyrhynchos', 'Mallard', 0.9],
			['Parus major', 'Great Tit', 0.02],
			['Gryllus rubens', 'Southeastern Field Cricket', 0.9],
			['Strix aluco', 'Tawny Owl', 0.4],
		]);
		expect(new Set(picks(days).map((b) => b.common))).toEqual(new Set(['Tawny Owl']));
	});
});
