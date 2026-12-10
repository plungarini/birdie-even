import { describe, expect, it } from 'vitest';
import { NOTIFY_DEFAULTS, parseNotify, serializeNotify } from '../../../server/shared/widget';

describe('notification choices', () => {
	it('are off and send nothing until switched on', () => {
		expect(parseNotify(null)).toEqual(NOTIFY_DEFAULTS);
		expect(NOTIFY_DEFAULTS.on).toBe(false);
		expect(serializeNotify(NOTIFY_DEFAULTS)).toBe('');
	});

	it('round-trip', () => {
		const prefs = { on: true, daily: 'time', hour: 6, streak: false, milestone: true } as const;
		expect(serializeNotify(prefs)).toBe('1.time.6.0.1');
		expect(parseNotify('1.time.6.0.1')).toEqual(prefs);
	});

	it('fall back to the defaults for garbage', () => {
		expect(parseNotify('1.nope.99.x.y')).toEqual({ ...NOTIFY_DEFAULTS, on: true });
		expect(parseNotify('0.time.6.0.0').on).toBe(false);
	});
});
