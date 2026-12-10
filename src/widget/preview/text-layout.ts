// Text the way the device draws it: wrapped to the container's width, glyph by glyph from the captured font.
// Imported only through frame.ts, so the glyph data stays in the lazy chunk.
import { G2_FONT_GLYPHS, G2_FONT_KERN } from './glyphs';

export const LINE_PX = 27;
const PLACEHOLDER_ADV = 4;

const kern = new Map<string, number>();
for (const [delta, pairs] of Object.entries(G2_FONT_KERN)) {
	for (let i = 0; i + 1 < pairs.length; i += 2) kern.set(pairs.slice(i, i + 2), Number(delta));
}

function advance(char: string, next = ''): number {
	const glyph = G2_FONT_GLYPHS[char];
	const base = glyph ? (glyph[0] as number) : (char.codePointAt(0) ?? 0) >= 0x2e80 ? 20 : PLACEHOLDER_ADV;
	return base + (next ? (kern.get(char + next) ?? 0) : 0);
}

export function textWidth(text: string): number {
	const chars = Array.from(text);
	return chars.reduce((sum, ch, i) => sum + advance(ch, chars[i + 1]), 0);
}

// A word wider than the line is broken between characters.
function breakWord(word: string, width: number): string[] {
	const parts: string[] = [];
	let part = '';
	for (const ch of Array.from(word)) {
		if (part && textWidth(part + ch) > width) {
			parts.push(part);
			part = ch;
		} else part += ch;
	}
	return [...parts, part];
}

export function wrapText(text: string, width: number): string[] {
	return text.split('\n').flatMap((paragraph) => {
		const lines: string[] = [];
		// Null until the first word, so that leading spaces (right-aligned rows) are kept.
		let line: string | null = null;
		for (const word of paragraph.split(' ')) {
			const joined: string = line === null ? word : `${line} ${word}`;
			if (textWidth(joined) <= width) line = joined;
			else {
				if (line) lines.push(line);
				const parts = breakWord(word, width);
				line = parts.pop() ?? '';
				lines.push(...parts);
			}
		}
		return [...lines, line ?? ''];
	});
}

/** Calls `plot` for every lit pixel of one line; `step` is the brightness 1..9. */
export function drawLine(line: string, plot: (x: number, y: number, step: number) => void): void {
	const chars = Array.from(line);
	let pen = 0;
	chars.forEach((ch, i) => {
		const glyph = G2_FONT_GLYPHS[ch];
		if (glyph && glyph.length > 4) {
			const [, left, top, width, packed] = glyph as [number, number, number, number, string];
			let at = 0;
			for (const code of packed) {
				if (code >= 'a') at += code.charCodeAt(0) - 102;
				else {
					if (code !== '0') plot(pen + left + (at % width), top + Math.floor(at / width), Number(code));
					at += 1;
				}
			}
		}
		pen += advance(ch, chars[i + 1]);
	});
}
