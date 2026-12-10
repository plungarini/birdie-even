import { describe, expect, it } from 'vitest';
import { localDate, localInstant, localTime, polarSun, sunTimes } from '../../../../server/lib/widget/data';

const near = (actual: number, iso: string) => expect(Math.abs(actual - Date.parse(iso))).toBeLessThan(3 * 60_000);

describe('sunTimes', () => {
	it('matches published times for London at the June solstice', () => {
		const sun = sunTimes('2026-06-21', 'Europe/London', 51.5, 0)!;
		near(sun.sunrise, '2026-06-21T03:43:00Z');
		near(sun.sunset, '2026-06-21T20:21:00Z');
	});

	it('stays on the local date next to the date line', () => {
		const { sunrise } = sunTimes('2026-12-10', 'Pacific/Apia', -13.8, -171.8)!;
		expect(localDate(sunrise, 'Pacific/Apia')).toBe('2026-12-10');
	});

	it('answers null in polar day and night', () => {
		expect(sunTimes('2026-12-21', 'Europe/Oslo', 78.2, 15.6)).toBeNull();
		expect(polarSun('2026-12-21', 'Europe/Oslo', 78.2, 15.6)).toBe('night');
		expect(polarSun('2026-06-21', 'Europe/Oslo', 78.2, 15.6)).toBe('day');
		expect(polarSun('2026-06-21', 'Europe/Rome', 45.5, 9)).toBeNull();
	});
});

describe('zone', () => {
	it('converts across a DST change', () => {
		expect(new Date(localInstant('2026-03-29', 12, 'Europe/Rome')).toISOString()).toBe('2026-03-29T10:00:00.000Z');
		expect(localTime(Date.parse('2026-03-28T05:00:00Z'), 'Europe/Rome')).toBe('06:00');
		expect(localDate(Date.parse('2026-12-10T23:30:00Z'), 'Europe/Rome')).toBe('2026-12-11');
	});

	it('treats an unknown zone as UTC', () => {
		expect(localTime(Date.parse('2026-12-10T05:07:00Z'), 'Nowhere/None')).toBe('05:07');
	});
});
