import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isWidgetResponse, previewQuery } from '../../../src/widget/preview/fetch-widget';

const manifest = JSON.parse(readFileSync(new URL('../../../public/widget/manifest.json', import.meta.url), 'utf8'));

describe('previewQuery', () => {
	it('sends what the manifest would, leaving out empty values', () => {
		expect(previewQuery({ view: 'life', cell: '', nf: '1.dawn.7.1.1' })).toBe('view=life&nf=1.dawn.7.1.1');
	});
});

describe('isWidgetResponse', () => {
	it('needs every bound field', () => {
		expect(isWidgetResponse(manifest.defaultData.response)).toBe(true);
		expect(isWidgetResponse({ t1: 'x' })).toBe(false);
		expect(isWidgetResponse(null)).toBe(false);
	});
});
