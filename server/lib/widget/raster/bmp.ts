import type { Raster } from './raster';

const LEVELS = 16;
const HEADER = 14 + 40 + LEVELS * 4;

const strideOf = (width: number) => Math.ceil(width / 4) * 4;

/** An 8 bit BMP with a 16 grey palette, as base64: what the widget response carries for an image container. */
export const encodeBmp = (raster: Raster): string => encodeGrey(raster.pixels(), raster.width, raster.height);

/** The same from finished pixels: levels 0..15, one per byte, top row first. */
export function encodeGrey(pixels: Uint8Array, width: number, height: number): string {
	const stride = strideOf(width);
	const out = new Uint8Array(HEADER + stride * height);
	const view = new DataView(out.buffer);
	out[0] = 0x42;
	out[1] = 0x4d;
	view.setUint32(2, out.length, true);
	view.setUint32(10, HEADER, true);
	view.setUint32(14, 40, true);
	view.setInt32(18, width, true);
	view.setInt32(22, height, true);
	view.setUint16(26, 1, true);
	view.setUint16(28, 8, true);
	view.setUint32(34, stride * height, true);
	view.setUint32(46, LEVELS, true);
	for (let i = 0; i < LEVELS; i++) out.fill(i * 17, 54 + i * 4, 57 + i * 4);
	for (let y = 0; y < height; y++) out.set(pixels.subarray((height - 1 - y) * width, (height - y) * width), HEADER + y * stride);
	return toBase64(out);
}

export interface GreyImage {
	width: number;
	height: number;
	pixels: Uint8Array;
}

/** Reads back a BMP written by `encodeGrey`, so a cached photo can be composed into another image. */
export function decodeGrey(base64: string): GreyImage {
	const text = atob(base64);
	const int = (at: number) => text.charCodeAt(at) | (text.charCodeAt(at + 1) << 8);
	const width = int(18);
	const height = int(22);
	const stride = strideOf(width);
	const pixels = new Uint8Array(width * height);
	for (let y = 0; y < height; y++) {
		const row = HEADER + (height - 1 - y) * stride;
		for (let x = 0; x < width; x++) pixels[y * width + x] = text.charCodeAt(row + x);
	}
	return { width, height, pixels };
}

function toBase64(bytes: Uint8Array): string {
	let text = '';
	for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(text);
}
