import { describe, expect, it } from 'vitest';
import { dawnWindowOn, isDawnAt } from '../../server/shared/dawn-window';
import { isInDawnWindow } from '../../src/points/dawn';
import { DAWN_BONUS, sessionPoints } from '../../src/points/rules';
import type { JournalSessionDetection } from '../../src/journal/types';

const MIN = 60_000;
const rome = { tz: 'Europe/Rome', lat: 45.5, lng: 9.2 };

describe('dawn window', () => {
	const window = dawnWindowOn('2026-06-21', rome.tz, rome.lat, rome.lng)!;
	const at = (ms: number) => isDawnAt(ms, rome.tz, rome.lat, rome.lng);

	it('runs from 45 minutes before sunrise to 75 after', () => {
		expect(window.end - window.start).toBe(120 * MIN);
		expect(at(window.start)).toBe(true);
		expect(at(window.end)).toBe(true);
		expect(at(window.start - MIN)).toBe(false);
		expect(at(window.end + MIN)).toBe(false);
	});

	it('is closed in polar day and night', () => {
		expect(dawnWindowOn('2026-12-21', 'Europe/Oslo', 78.2, 15.6)).toBeNull();
		expect(isDawnAt(Date.parse('2026-06-21T03:00:00Z'), 'Europe/Oslo', 78.2, 15.6)).toBe(false);
	});

	it('is closed without a saved place', () => {
		expect(isInDawnWindow(window.start, { locationLat: null, locationLon: null })).toBe(false);
	});
});

describe('dawn points', () => {
	const detection = (name: string, dawnDay?: string): JournalSessionDetection => ({
		scientific_name: name,
		common_name: name,
		image_url: '',
		taxonomy: null,
		bestConfidence: 0.9,
		count: 1,
		firstDetectedAt: Date.parse('2026-06-21T04:00:00Z'),
		lastDetectedAt: Date.parse('2026-06-21T04:00:00Z'),
		dawnDay,
	});
	const score = (detections: JournalSessionDetection[], earned: string[] = []) =>
		sessionPoints(
			{ detections },
			{ knownSpecies: new Set(['a', 'b']), botdHeardDays: new Set(), dawnHeardDays: new Set(earned) },
		);

	it('pays once per day, however many birds', () => {
		const result = score([detection('a', '2026-06-21'), detection('b', '2026-06-21')]);
		expect(result.dawn).toBe(DAWN_BONUS);
		expect(result.total).toBe(DAWN_BONUS + 4);
		expect(result.dawnDays).toEqual(['2026-06-21']);
	});

	it('pays nothing for a day already earned or a detection without the flag', () => {
		expect(score([detection('a', '2026-06-21')], ['2026-06-21']).dawn).toBe(0);
		expect(score([detection('a')]).dawn).toBe(0);
	});
});
