import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WIDGET_LAYOUT, type WidgetResponse } from '../../../server/shared/widget';
import { decodeBmp } from '../../../src/widget/preview/bmp-decode';
import { renderFrame, type Frame } from '../../../src/widget/preview/frame';
import { textWidth, wrapText } from '../../../src/widget/preview/text-layout';

const fixture: WidgetResponse = JSON.parse(
	readFileSync(new URL('../../../public/widget/fixture.json', import.meta.url), 'utf8'),
).response;

const litOutsideContainers = (frame: Frame, mode: 'card' | 'expanded') => {
	const boxes = [...WIDGET_LAYOUT[mode].textObject, ...WIDGET_LAYOUT[mode].imageObject];
	return frame.pixels.filter((grey, i) => {
		const [x, y] = [i % frame.width, Math.floor(i / frame.width)];
		return (
			grey > 0 &&
			!boxes.some((b) => x >= b.xPosition && x < b.xPosition + b.width && y >= b.yPosition && y < b.yPosition + b.height)
		);
	}).length;
};

describe('decodeBmp', () => {
	it('reads the size and greys of a widget image', () => {
		const image = decodeBmp(fixture.art)!;
		expect([image.width, image.height]).toEqual([100, 100]);
		expect(image.pixels.some((p) => p > 0)).toBe(true);
		expect(image.pixels.every((p) => p % 17 === 0)).toBe(true);
	});

	it('rejects what is not a BMP', () => {
		for (const raw of ['', ' ', 'aGVsbG8=', '%%']) expect(decodeBmp(raw)).toBeNull();
	});
});

describe('wrapText', () => {
	it('keeps leading spaces, which right-align a row', () => {
		expect(wrapText('    9 species', 200)).toEqual(['    9 species']);
	});

	it('keeps every line within the width, breaking long words', () => {
		const lines = wrapText(`${fixture.bodyC} ${'w'.repeat(60)}`, 200);
		expect(lines.length).toBeGreaterThan(2);
		for (const line of lines) expect(textWidth(line)).toBeLessThanOrEqual(200);
	});
});

describe.each(['card', 'expanded'] as const)('renderFrame %s', (mode) => {
	it('draws only inside the layout containers', () => {
		const frame = renderFrame(fixture, mode);
		expect(frame.pixels.some((p) => p > 0)).toBe(true);
		expect(litOutsideContainers(frame, mode)).toBe(0);
	});

	it('draws nothing for blank content', () => {
		const blank = Object.fromEntries(Object.keys(fixture).map((key) => [key, ' '])) as unknown as WidgetResponse;
		expect(renderFrame(blank, mode).pixels.some((p) => p > 0)).toBe(false);
	});
});
