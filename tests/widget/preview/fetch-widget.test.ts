import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isWidgetResponse, previewQuery } from '../../../src/widget/preview/fetch-widget';

const manifest = JSON.parse(readFileSync(new URL('../../../public/widget/manifest.json', import.meta.url), 'utf8'));

describe('previewQuery', () => {
	it('sends what the manifest would, leaving out empty values', () => {
		expect(previewQuery({ view: 'life', cell: '', dp: 'auto' }, null)).toBe('view=life&dp=auto');
	});

	it('forces the picked daypart and a matching time', () => {
		const query = new URLSearchParams(previewQuery({ dp: 'auto' }, 'night', new Date(2026, 11, 10, 8)));
		expect(query.get('dp')).toBe('night');
		expect(new Date(query.get('at')!).getHours()).toBe(23);
	});
});

describe('isWidgetResponse', () => {
	it('needs every bound field', () => {
		expect(isWidgetResponse(manifest.defaultData.response)).toBe(true);
		expect(isWidgetResponse({ t1: 'x' })).toBe(false);
		expect(isWidgetResponse(null)).toBe(false);
	});
});
