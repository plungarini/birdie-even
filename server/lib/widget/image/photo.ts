import { IMAGE_SIZES, MAX_LEVEL, PHOTO_RADIUS } from '../../../shared/widget';
import { dither } from './dither';
import { decodeLuma, type Luma } from './jpeg';
import { levelTable } from './quantize';
import { roundedCover } from './round-mask';

export interface PhotoSpec {
	/** The image, which is the container's size. */
	width: number;
	height: number;
	/** Side of the square photo, centred in the image. */
	side: number;
	radius: number;
	maxLevel: number;
}

/** The 100x100 art slot. `side` 75 shows an iNaturalist square without resampling. */
export const heroSpec = (maxLevel: number = MAX_LEVEL.day, side: number = IMAGE_SIZES.art.width): PhotoSpec => ({
	...IMAGE_SIZES.art,
	side,
	radius: PHOTO_RADIUS,
	maxLevel,
});

/** For each output pixel along one axis: the two source indices around it and the weight of the second. */
function taps(side: number, source: number, start: number) {
	const at = new Int32Array(side);
	const next = new Int32Array(side);
	const weight = new Float32Array(side);
	for (let i = 0; i < side; i++) {
		const s = start + Math.min(source - 1, Math.max(0, ((i + 0.5) * source) / side - 0.5));
		at[i] = s | 0;
		next[i] = Math.min(start + source - 1, (s | 0) + 1);
		weight[i] = s - (s | 0);
	}
	return { at, next, weight };
}

/** Brightness the photo's average is brought to: a bright sky must not become a solid block of light. */
const TARGET_MEAN = { low: 0.34, high: 0.42 };
/** Local contrast: how much of the difference to the neighbourhood is added back, and the neighbourhood's radius. */
const SHARPEN = 0.7;
const SHARPEN_RADIUS = 4;

/** Box blur, separable, edges clamped. */
function blur(src: Float32Array, size: number, radius: number): Float32Array {
	const pass = (from: Float32Array, horizontal: boolean): Float32Array => {
		const to = new Float32Array(from.length);
		const span = 2 * radius + 1;
		for (let line = 0; line < size; line++) {
			const at = (i: number) => (horizontal ? line * size + i : i * size + line);
			let sum = 0;
			for (let i = -radius; i <= radius; i++) sum += from[at(Math.min(size - 1, Math.max(0, i)))]!;
			for (let i = 0; i < size; i++) {
				to[at(i)] = sum / span;
				sum += from[at(Math.min(size - 1, i + radius + 1))]! - from[at(Math.max(0, i - radius))]!;
			}
		}
		return to;
	};
	return pass(pass(src, true), false);
}

/** Levels 0..1 of the centre crop scaled to `side`: auto-levels, then an average brightness that suits the glasses. */
function scaled(luma: Luma, side: number): Float32Array {
	const { data } = luma;
	const table = levelTable(luma, 1);
	const crop = Math.min(luma.width, luma.height);
	const xs = taps(side, crop, (luma.width - crop) >> 1);
	const ys = taps(side, crop, (luma.height - crop) >> 1);
	const out = new Float32Array(side * side);
	let total = 0;
	for (let y = 0; y < side; y++) {
		const upper = ys.at[y]! * luma.width;
		const lower = ys.next[y]! * luma.width;
		const fy = ys.weight[y]!;
		for (let x = 0; x < side; x++) {
			const a = xs.at[x]!;
			const b = xs.next[x]!;
			const fx = xs.weight[x]!;
			const above = table[data[(upper + a) * 3]!]! * (1 - fx) + table[data[(upper + b) * 3]!]! * fx;
			const below = table[data[(lower + a) * 3]!]! * (1 - fx) + table[data[(lower + b) * 3]!]! * fx;
			total += out[y * side + x] = above * (1 - fy) + below * fy;
		}
	}
	const mean = Math.min(0.95, Math.max(0.05, total / out.length));
	const target = mean > TARGET_MEAN.high ? TARGET_MEAN.high : mean < TARGET_MEAN.low ? TARGET_MEAN.low : mean;
	const gamma = Math.min(3.5, Math.max(0.6, Math.log(target) / Math.log(mean)));
	const soft = out.map((v) => v ** gamma);
	const around = blur(soft, side, SHARPEN_RADIUS);
	return soft.map((v, i) => Math.min(1, Math.max(0, v + SHARPEN * (v - around[i]!))));
}

/** Centre crop, bilinear scale, tone, local contrast, round the corners and dither. */
function compose(luma: Luma, { width, height, side, radius, maxLevel }: PhotoSpec): Uint8Array {
	const levels = scaled(luma, side);
	const left = (width - side) >> 1;
	const top = (height - side) >> 1;
	const out = new Uint8Array(width * height);
	for (let y = 0; y < side; y++) {
		for (let x = 0; x < side; x++) {
			const level = levels[y * side + x]! * maxLevel * roundedCover(x, y, side, side, radius);
			out[(top + y) * width + left + x] = dither(level, x, y);
		}
	}
	return out;
}

/** A JPEG as finished grey pixels (levels 0..maxLevel, top row first). Throws if it cannot be decoded. */
export const renderPhoto = (bytes: Uint8Array, spec: PhotoSpec): Uint8Array => compose(decodeLuma(bytes), spec);
