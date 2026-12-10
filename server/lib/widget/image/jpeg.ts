import jpeg from 'jpeg-js';

/** 75x75 squares are what we expect; this only keeps a surprise upstream file from eating the CPU budget. */
const MAX_MEGAPIXELS = 0.3;

export interface Luma {
	width: number;
	height: number;
	/** Three bytes per pixel, the first of which is the luminance. */
	data: Uint8Array;
}

/**
 * Decodes without the colour conversion: a JPEG stores luminance as its first channel, which is all a grey
 * screen needs. Throws on anything that is not a small JPEG.
 */
export function decodeLuma(bytes: Uint8Array): Luma {
	return jpeg.decode(bytes, {
		useTArray: true,
		formatAsRGBA: false,
		colorTransform: false,
		maxResolutionInMP: MAX_MEGAPIXELS,
		maxMemoryUsageInMB: 16,
	});
}
