import { describe, expect, it } from 'vitest';
import { DEFAULT_BOTD_CONFIG } from '../../../server/shared/botd-config';
import { parseNotify, parsePrefs } from '../../../server/shared/widget';
import { widgetValues, type ValueSources } from '../../../src/widget/mirror/values';
import { createMirrorWriter } from '../../../src/widget/mirror/writer';

const sources: ValueSources = {
	settings: { view: 'today', prefs: parsePrefs('today.fact:0'), notify: parseNotify(null), loaded: true },
	place: { lat: 45.464211, lon: 9.191383, locale: 'it' },
	botd: DEFAULT_BOTD_CONFIG,
	timeZone: 'Europe/Rome',
	life: null,
};

describe('widgetValues', () => {
	it('sends the cell, never the coordinates', () => {
		const values = widgetValues(sources);
		expect(values).toMatchObject({ view: 'today', p: 'today.fact:0', cell: '45.5,9', lang: 'it' });
		expect(JSON.stringify(values)).not.toMatch(/45\.46|9\.19/);
	});

	it('clears the cell without a location and leaves an unloaded life list alone', () => {
		const values = widgetValues({ ...sources, place: { lat: null, lon: null, locale: 'en_us' } });
		expect(values.cell).toBe('');
		expect(values).not.toHaveProperty('life');
	});
});

describe('createMirrorWriter', () => {
	it('writes changed keys only and retries a failed one', async () => {
		const writes: [string, string][] = [];
		let ok = false;
		const write = createMirrorWriter(async (key, value) => {
			writes.push([key, value]);
			return key !== 'birdie.widget.cell' || ok;
		});
		await write({ view: 'today', cell: '45.5,9' });
		ok = true;
		await write({ view: 'today', cell: '45.5,9' });
		await write({ view: 'life', cell: '45.5,9' });
		expect(writes.map(([key]) => key.split('.').at(-1))).toEqual(['view', 'cell', 'cell', 'view']);
	});
});
