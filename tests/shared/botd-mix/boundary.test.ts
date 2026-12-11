import { describe, expect, it } from 'vitest';
import { MONTHS, picks, plan, pool } from './fixtures';

describe('month boundary', () => {
	// Small enough that neighbouring months share many birds.
	const species = pool(18, 24, 4);

	it('does not bring a bird back within 10 days', () => {
		const line = MONTHS.flatMap((month) => picks(plan(month, species, { previousSpecies: species })));
		line.forEach((bird, i) => {
			const recent = line.slice(Math.max(0, i - 10), i).map((b) => b.name);
			expect(recent, `day ${i}`).not.toContain(bird.name);
		});
	});

	it('leaves the end of a month alone, so the next month can rely on it', () => {
		for (const month of MONTHS) {
			const joined = picks(plan(month, species, { previousSpecies: species }));
			expect(joined.slice(-10)).toEqual(picks(plan(month, species)).slice(-10));
		}
	});
});
