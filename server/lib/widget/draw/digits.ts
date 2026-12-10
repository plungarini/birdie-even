import { WHITE, type Raster } from '../raster';

const WIDTH = 5;
const HEIGHT = 7;

/** 5x7 digits, one number per row, bit 4 is the left column. */
const GLYPHS: readonly (readonly number[])[] = [
	[14, 17, 19, 21, 25, 17, 14],
	[4, 12, 4, 4, 4, 4, 14],
	[14, 17, 1, 2, 4, 8, 31],
	[31, 2, 4, 2, 1, 17, 14],
	[2, 6, 10, 18, 31, 2, 2],
	[31, 16, 30, 1, 1, 17, 14],
	[6, 8, 16, 30, 17, 17, 14],
	[31, 1, 2, 4, 8, 8, 8],
	[14, 17, 17, 14, 17, 17, 14],
	[14, 17, 17, 15, 1, 2, 12],
];

export const numberWidth = (digits: number, scale: number): number => (digits * (WIDTH + 1) - 1) * scale;

/** A whole number centred on `cx`, `cy`, in a pixel font `scale` times 5x7. */
export function drawNumber(raster: Raster, value: number, cx: number, cy: number, scale: number, level = WHITE): void {
	const text = String(Math.max(0, Math.trunc(value)));
	const left = Math.round(cx - numberWidth(text.length, scale) / 2);
	const top = Math.round(cy - (HEIGHT * scale) / 2);
	for (let i = 0; i < text.length; i++) {
		GLYPHS[Number(text[i])]!.forEach((row, y) => {
			for (let x = 0; x < WIDTH; x++) {
				if (row & (16 >> x)) raster.fill(level, left + (i * (WIDTH + 1) + x) * scale, top + y * scale, scale, scale);
			}
		});
	}
}
