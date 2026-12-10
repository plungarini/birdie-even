import { describe, expect, it } from 'vitest';
import {
	parseDaypartPref,
	parsePrefs,
	parseViewId,
	serializePrefs,
	WIDGET_VIEWS,
} from '../../../server/shared/widget';

describe('widget prefs', () => {
	it('fills defaults and writes nothing for them', () => {
		const prefs = parsePrefs('');
		expect(prefs.today).toEqual({ fact: '1', dawn: '1' });
		expect(prefs.life).toEqual({ goal: 'milestone' });
		expect(prefs.dawn).toEqual({ units: 'metric', window: 'best' });
		expect(serializePrefs(prefs)).toBe('');
	});

	it('round trips changed values', () => {
		const raw = 'today.fact:0|dawn.units:imperial';
		expect(parsePrefs(raw).today.fact).toBe('0');
		expect(serializePrefs(parsePrefs(raw))).toBe(raw);
	});

	it('ignores unknown keys and invalid values', () => {
		expect(serializePrefs(parsePrefs('moon.x:1|today.fact:maybe|junk|:'))).toBe('');
	});

	it('falls back for an unknown view or daypart', () => {
		expect(parseViewId('nope')).toBe('today');
		expect(parseViewId(null)).toBe('today');
		expect(parseViewId('dawn')).toBe('dawn');
		expect(parseDaypartPref('night')).toBe('night');
		expect(parseDaypartPref('')).toBe('auto');
	});

	it('has a valid default for every pref in the catalog', () => {
		for (const view of WIDGET_VIEWS) {
			for (const def of view.prefs) expect(def.options.map((o) => o.value)).toContain(def.default);
		}
	});
});
