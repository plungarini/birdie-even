import { describe, expect, it } from 'vitest';
import { decodeLifeBlob, encodeLifeBlob, MAX_LIFE_BYTES, type LifeBlob } from '../../../server/shared/widget';

const blob: LifeBlob = {
	count: 142,
	streak: 3,
	lastWeek: '2026-W50',
	newThisWeek: 2,
	activeDays: ['2026-12-10', '2026-12-08'],
	species: ['Erithacus rubecula', 'Parus major', 'Pica pica'],
	points: 980,
	bestStreak: 6,
};

describe('life blob', () => {
	it('round trips', () => {
		expect(decodeLifeBlob(encodeLifeBlob(blob))).toEqual(blob);
	});

	it('round trips an empty life list', () => {
		const empty = { ...blob, count: 0, streak: 0, lastWeek: '', newThisWeek: 0, activeDays: [], species: [], points: 0, bestStreak: 0 };
		expect(decodeLifeBlob(encodeLifeBlob(empty))).toEqual(empty);
	});

	it('keeps at most 7 days and 3 species, without separators in names', () => {
		const days = Array.from({ length: 9 }, (_, i) => `2026-12-0${i + 1}`);
		const decoded = decodeLifeBlob(encodeLifeBlob({ ...blob, activeDays: days, species: ['A|b;c', 'D', 'E', 'F'] }));
		expect(decoded?.activeDays).toHaveLength(7);
		expect(decoded?.species).toEqual(['A b c', 'D', 'E']);
	});

	it('stays under the byte limit by dropping species', () => {
		const long = 'x'.repeat(200);
		const text = encodeLifeBlob({ ...blob, species: [long, long, long] });
		expect(text.length).toBeLessThan(MAX_LIFE_BYTES);
		expect(decodeLifeBlob(text)?.count).toBe(142);
	});

	it('rejects what is not a blob', () => {
		for (const raw of [undefined, null, '', 'abc', '1|2|3', 'x|0||0|||0|0', 'x'.repeat(500)]) {
			expect(decodeLifeBlob(raw)).toBeNull();
		}
	});
});
