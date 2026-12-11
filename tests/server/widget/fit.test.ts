import { getTextWidth, measureTextWrap } from '@evenrealities/pretext';
import { describe, expect, it } from 'vitest';
import { TEXT_SLOTS } from '../../../server/shared/widget';
import { fitLine, fitLines, fitText } from '../../../server/lib/widget/fit';

describe('fitText', () => {
	it('keeps what fits and blanks what is missing', () => {
		expect(fitText('European Robin', 'name')).toBe('European Robin');
		expect(fitText(undefined, 'name')).toBe(' ');
		expect(fitText('  ', 'name')).toBe(' ');
	});

	it.each([
		['German compound', 'Weißrückenspechtbeobachtungsstationsgartenrotschwanz'.repeat(8)],
		['CJK', '这是一个非常长的鸟类名称这是一个非常长的鸟类名称这是一个非常长的鸟类名称'.repeat(2)],
		['sentences', 'Robins often sing at night near street lamps. '.repeat(8)],
		['many bytes', '界'.repeat(600)],
	])('cuts %s to the lines of the slot with an ellipsis', (_, text) => {
		for (const [slot, lines] of [['name', 2], ['sideDim', 1], ['bodyC', 2]] as const) {
			const fitted = fitText(text, slot);
			expect(fitted.endsWith('…')).toBe(true);
			expect(measureTextWrap(fitted, TEXT_SLOTS[slot].width).lineCount).toBeLessThanOrEqual(lines);
			expect(new TextEncoder().encode(fitted).length).toBeLessThanOrEqual(512);
		}
	});

	// Seen in the simulator: a first line measured at 333 px broke in the 336 px box.
	it('leaves room for the glasses wrapping before the measured width', () => {
		const fitted = fitText('Il ciuffolotto è un uccello passeriforme della famiglia dei Fringillidi.', 'bodyC');
		expect(measureTextWrap(fitted, TEXT_SLOTS.bodyC.width - 8).lineCount).toBe(2);
		expect(fitted.endsWith('…')).toBe(true);
	});

	it('ends on a whole word when it can', () => {
		const fitted = fitText('Great spotted woodpecker and many other birds', 'sideDim');
		expect('Great spotted woodpecker and many other birds'.startsWith(`${fitted.slice(0, -1)} `)).toBe(true);
	});
});

describe('fitLines', () => {
	it('cuts each line on its own and leaves missing ones out', () => {
		const fitted = fitLines('side', 'a very long line '.repeat(5), undefined, 'short');
		expect(fitted.split('\n')).toHaveLength(2);
		expect(fitted.endsWith('…\nshort')).toBe(true);
	});
});

describe('fitLine', () => {
	it('keeps one line', () => {
		const line = fitLine('Phylloscopus collybita abietinus tristis fulvescens', 120);
		expect(getTextWidth(line)).toBeLessThanOrEqual(120);
		expect(line.endsWith('…')).toBe(true);
	});
});
