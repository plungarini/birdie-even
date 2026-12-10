import type { Shape } from './shapes';

/** The brightest of the 16 greys. */
export const WHITE = 15;

/** A tiny anti-aliased greyscale canvas. Levels run 0 (unlit) to 15, the glasses' 16 greys. */
export class Raster {
	private readonly levels: Float32Array;

	/** `maxLevel` dims everything painted: a drawing is designed in 0..15 and capped at night. */
	constructor(
		readonly width: number,
		readonly height: number,
		private readonly maxLevel: number = WHITE,
	) {
		this.levels = new Float32Array(width * height);
	}

	/** Paints `level` where the signed distance is negative, softening the edge over one pixel. */
	paint(level: number, shape: Shape): this {
		const [left, top, right, bottom] = shape.box ?? [0, 0, this.width, this.height];
		const target = (level * this.maxLevel) / WHITE;
		const lastX = Math.min(this.width, Math.ceil(right) + 1);
		const lastY = Math.min(this.height, Math.ceil(bottom) + 1);
		for (let y = Math.max(0, Math.floor(top) - 1); y < lastY; y++) {
			for (let x = Math.max(0, Math.floor(left) - 1); x < lastX; x++) {
				const cover = Math.min(1, 0.5 - shape(x + 0.5, y + 0.5));
				if (cover > 0) this.levels[y * this.width + x] += (target - this.levels[y * this.width + x]) * cover;
			}
		}
		return this;
	}

	/** A hard-edged block, for pixel fonts and bars. */
	fill(level: number, left: number, top: number, width: number, height: number): this {
		const target = (level * this.maxLevel) / WHITE;
		const from = Math.max(0, left);
		const to = Math.max(from, Math.min(this.width, left + width));
		for (let y = Math.max(0, top); y < Math.min(this.height, top + height); y++) {
			this.levels.fill(target, y * this.width + from, y * this.width + to);
		}
		return this;
	}

	/** Copies finished pixels (one level per byte, top row first), undimmed, to `left`, `top`; they must fit. */
	blit(pixels: Uint8Array, width: number, left: number, top: number): this {
		for (let row = 0; row * width < pixels.length; row++) {
			this.levels.set(pixels.subarray(row * width, (row + 1) * width), (top + row) * this.width + left);
		}
		return this;
	}

	/** One byte per pixel, rounded to a whole level, top row first. */
	pixels(): Uint8Array {
		const out = new Uint8Array(this.levels.length);
		for (let i = 0; i < out.length; i++) out[i] = (this.levels[i]! + 0.5) | 0;
		return out;
	}
}
