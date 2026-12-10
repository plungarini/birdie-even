import { describe, expect, it } from 'vitest';
import { listeningWindow, outlookAt, type HourForecast } from '../../../../server/lib/widget/data';

const HOUR = 3_600_000;
const SUNRISE = Date.parse('2026-05-01T04:10:00Z');
const hour = (h: number, over: Partial<HourForecast> = {}): HourForecast => ({
	at: Date.parse('2026-05-01T00:00:00Z') + h * HOUR,
	tempC: 12,
	windKmh: 5,
	weatherCode: 1,
	precipitationMm: 0,
	rainChance: h * 10,
	...over,
});
const day = (over: Record<number, Partial<HourForecast>> = {}) => [0, 1, 2, 3, 4, 5, 6, 7].map((h) => hour(h, over[h]));

describe('listeningWindow', () => {
	it('spans 45 minutes before to 75 after sunrise', () => {
		expect(listeningWindow(day(), SUNRISE, 'best')).toEqual({
			start: SUNRISE - 45 * 60_000,
			end: SUNRISE + 75 * 60_000,
			level: 'good',
			reason: 'calm',
		});
	});

	it('trims poor hours in best mode only', () => {
		const hours = day({ 3: { precipitationMm: 1 } });
		expect(listeningWindow(hours, SUNRISE, 'best')).toMatchObject({ start: hour(4).at, level: 'good' });
		expect(listeningWindow(hours, SUNRISE, 'sunrise')).toMatchObject({ level: 'poor', reason: 'rain' });
	});

	it('is poor with the reason when every hour is', () => {
		const windy = { windKmh: 40 };
		const hours = day({ 3: windy, 4: windy, 5: windy });
		expect(listeningWindow(hours, SUNRISE, 'best')).toMatchObject({ level: 'poor', reason: 'wind' });
	});

	it('is null outside the forecast', () => {
		expect(listeningWindow(day(), SUNRISE + 48 * HOUR, 'best')).toBeNull();
	});
});

describe('outlookAt', () => {
	it('reads the hour in progress and six hours of rain', () => {
		expect(outlookAt(day(), hour(1).at + 60_000)).toMatchObject({
			rainBars: [10, 20, 30, 40, 50, 60],
			rainChance: 60,
		});
		expect(outlookAt(day(), SUNRISE + 48 * HOUR)).toBeNull();
	});
});
