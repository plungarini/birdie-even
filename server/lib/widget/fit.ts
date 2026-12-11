// Cuts a text to its slot, measured with the glasses' own font metrics, so that no container ever scrolls.
import { getTextWidth, measureTextWrap } from '@evenrealities/pretext';
import { BLANK_TEXT, MAX_TEXT_BYTES, TEXT_SLOTS, type TextField } from '../../shared/widget';

const ELLIPSIS = '…';
// The glasses wrap a little before the measured width: a line 3 px short of its box still broke.
const WIDTH_MARGIN = 8;
const encoder = new TextEncoder();

const small = (text: string) => encoder.encode(text).length <= MAX_TEXT_BYTES;

// The longest beginning of `text` that, with an ellipsis, still passes `fits`.
function cut(text: string, fits: (candidate: string) => boolean): string {
	const chars = Array.from(text);
	let low = 0;
	let high = chars.length;
	while (low < high) {
		const mid = Math.ceil((low + high) / 2);
		if (fits(chars.slice(0, mid).join('') + ELLIPSIS)) low = mid;
		else high = mid - 1;
	}
	let kept = chars.slice(0, low).join('');
	// Prefer to end on a whole word, unless that throws away much of what fits.
	const space = kept.lastIndexOf(' ');
	if (chars[low] !== ' ' && space > kept.length * 0.5) kept = kept.slice(0, space);
	return kept.replace(/[\s,;:.]+$/, '') + ELLIPSIS;
}

/** One line of at most `width` px, for texts made of several independent lines. */
export function fitLine(text: string, width: number): string {
	const line = text.replace(/\s+/g, ' ').trim();
	const fits = (s: string) => getTextWidth(s) <= width - WIDTH_MARGIN && small(s);
	return fits(line) ? line : cut(line, fits);
}

/** The text as its slot can show it; never empty. */
export function fitText(text: string | undefined, slot: TextField): string {
	// Leading empty lines are kept: they position a text under another one.
	const value = text?.replace(/\r/g, '').replace(/^[ \t]+|\s+$/g, '');
	if (!value) return BLANK_TEXT;
	const { width, lines } = TEXT_SLOTS[slot];
	const fits = (s: string) => small(s) && measureTextWrap(s, width - WIDTH_MARGIN).lineCount <= lines;
	return fits(value) ? value : cut(value, fits);
}

/** Separate lines, each cut to the slot's width on its own; missing ones are left out. */
export function fitLines(slot: TextField, ...lines: (string | null | false | undefined)[]): string {
	const { width } = TEXT_SLOTS[slot];
	return lines
		.filter((line): line is string => Boolean(line))
		.map((line) => fitLine(line, width))
		.join('\n');
}
