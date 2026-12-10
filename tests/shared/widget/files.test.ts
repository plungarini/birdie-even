// The committed public/widget files: in sync with the generator and valid as a widget.
import { readFileSync } from 'node:fs';
import { getTextWidth } from '@evenrealities/pretext';
import { describe, expect, it } from 'vitest';
import { buildWidgetFiles } from '../../../scripts/gen-widget';
import { logomarksSource } from '../../../scripts/widget-logomark';
import {
	IMAGE_SIZES,
	MAX_DEFAULT_TEXT_BYTES,
	PARK_IMAGE_SIZE,
	TEXT_SLOTS,
	WIDGET_LAYOUT,
	WIDGET_STORAGE_KEYS,
	type ImageField,
	type TextField,
} from '../../../server/shared/widget';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../../public/widget/${name}`, import.meta.url), 'utf8'));
const manifest = read('manifest.json');
const responses: [string, Record<string, string>][] = [
	['defaultData', manifest.defaultData.response],
	['fixture', read('fixture.json').response],
];
const imageSizes = { ...IMAGE_SIZES, park: PARK_IMAGE_SIZE };

describe('public/widget', () => {
	it('equals the generator output (run `npm run gen:widget`)', () => {
		for (const [name, value] of Object.entries(buildWidgetFiles())) {
			expect(read(name), name).toEqual(JSON.parse(JSON.stringify(value)));
		}
	});

	it('has the logomarks the generator draws', () => {
		const committed = readFileSync(new URL('../../../server/shared/widget/logomarks.gen.ts', import.meta.url), 'utf8');
		expect(committed.replace(/\r/g, '')).toBe(logomarksSource().replace(/\r/g, ''));
	});

	it('binds every container to a mapped response field', () => {
		for (const view of Object.values(WIDGET_LAYOUT)) {
			for (const { containerName } of [...view.textObject, ...view.imageObject]) {
				const field = manifest.bindings[containerName].from.replace('data.', '');
				expect(manifest.data.responseMap[field], containerName).toBe(`$.${field}`);
			}
		}
	});

	it('sends every storage key as a query parameter', () => {
		for (const [param, key] of Object.entries(WIDGET_STORAGE_KEYS)) {
			expect(manifest.config[param].source.localStorage).toBe(key);
			expect(manifest.data.request.query[param]).toEqual({ from: `config.${param}` });
			expect(typeof manifest.defaultData.config[param]).toBe('string');
		}
	});
});

describe.each(responses)('%s response', (name, response) => {
	it('has every mapped field', () => {
		for (const field of Object.keys(manifest.data.responseMap)) expect(typeof response[field], field).toBe('string');
	});

	it('fits its text containers', () => {
		for (const [field, spec] of Object.entries(TEXT_SLOTS) as [TextField, (typeof TEXT_SLOTS)['name']][]) {
			const lines = response[field].split('\n');
			expect(lines.length, field).toBeLessThanOrEqual(spec.lines);
			for (const line of lines) expect(getTextWidth(line), `${field}: ${line}`).toBeLessThanOrEqual(spec.width);
			if (name === 'defaultData') {
				expect(Buffer.byteLength(response[field]!), field).toBeLessThanOrEqual(MAX_DEFAULT_TEXT_BYTES);
			}
		}
	});

	it('has BMPs of the container sizes', () => {
		for (const [field, size] of Object.entries(imageSizes) as [ImageField | 'park', { width: number; height: number }][]) {
			const bytes = Buffer.from(response[field], 'base64');
			expect(bytes.toString('latin1', 0, 2), field).toBe('BM');
			expect([bytes.readInt32LE(18), bytes.readInt32LE(22)], field).toEqual([size.width, size.height]);
			const pixels = bytes.subarray(bytes.readUInt32LE(10));
			expect(pixels.every((p) => p < 16), field).toBe(true);
		}
	});
});

describe('public/widget notifications', () => {
	it('polls the Worker at a valid interval', () => {
		expect(manifest.notify).toEqual({ interval: 300, endpoint: 'https://birdie-even.plungarini.workers.dev/notifications' });
		expect(manifest.notify.interval).toBeGreaterThanOrEqual(60);
	});
});
