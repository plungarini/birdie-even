import { describe, expect, it } from 'vitest';
import { addWeek, isoWeekKey, weekOrdinal, weekStreak } from '../../server/shared/weeks';

// Local noon, so the key does not depend on the machine's time zone.
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();

describe('isoWeekKey', () => {
	it('puts the days around New Year in the week of their Thursday', () => {
		expect(isoWeekKey(at(2026, 12, 31))).toBe('2026-W53');
		expect(isoWeekKey(at(2027, 1, 3))).toBe('2026-W53');
		expect(isoWeekKey(at(2027, 1, 4))).toBe('2027-W01');
		expect(isoWeekKey(at(2024, 12, 30))).toBe('2025-W01');
	});
});

describe('weekOrdinal', () => {
	it('steps by one across a 53-week year', () => {
		expect(weekOrdinal('2027-W01')! - weekOrdinal('2026-W53')!).toBe(1);
	});

	it('rejects malformed keys', () => {
		expect(weekOrdinal('2026-12')).toBeNull();
	});
});

describe('weekStreak', () => {
	const now = at(2026, 12, 10); // 2026-W50

	it('is empty without activity', () => {
		expect(weekStreak([], now)).toEqual({ current: 0, best: 0 });
	});

	it('keeps the current run while it reaches this week or last week', () => {
		expect(weekStreak(['2026-W48', '2026-W49'], now)).toEqual({ current: 2, best: 2 });
		expect(weekStreak(['2026-W49', '2026-W50'], now)).toEqual({ current: 2, best: 2 });
	});

	it('drops a run that ended earlier but remembers the best', () => {
		const weeks = ['2026-W10', '2026-W11', '2026-W12', '2026-W48'];
		expect(weekStreak(weeks, now)).toEqual({ current: 0, best: 3 });
	});
});

describe('addWeek', () => {
	it('keeps the list sorted and unique', () => {
		expect(addWeek(['2026-W50'], '2026-W49')).toEqual(['2026-W49', '2026-W50']);
		expect(addWeek(['2026-W50'], '2026-W50')).toEqual(['2026-W50']);
	});
});
