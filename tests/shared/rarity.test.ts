import { describe, expect, it } from 'vitest';
import { weekOf } from '../../server/shared/botd-mix';
import { tierFromProbability } from '../../server/shared/rarity';

describe('tierFromProbability', () => {
	it.each([
		[0.9, 'very_common'],
		[0.5, 'very_common'],
		[0.49, 'common'],
		[0.25, 'common'],
		[0.24, 'uncommon'],
		[0.1, 'uncommon'],
		[0.09, 'rare'],
		[0.03, 'rare'],
		[0.029, 'legendary'],
		[undefined, 'legendary'],
	])('puts %s in %s', (probability, tier) => {
		expect(tierFromProbability(probability)).toBe(tier);
	});
});

describe('weekOf', () => {
	it('splits every month into four weeks', () => {
		const dates = ['2026-01-01', '2026-01-08', '2026-01-31', '2026-02-01', '2026-12-31'];
		expect(dates.map(weekOf)).toEqual([1, 2, 4, 5, 48]);
	});
});
