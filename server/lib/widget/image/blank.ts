import { encodeGrey } from '../raster';

const made = new Map<string, string>();

/** An all-black image: unlit, so invisible. Made once per size, then reused. */
export function blankBmp({ width, height }: { width: number; height: number }): string {
	const key = `${width}x${height}`;
	let bmp = made.get(key);
	if (!bmp) made.set(key, (bmp = encodeGrey(new Uint8Array(width * height), width, height)));
	return bmp;
}
