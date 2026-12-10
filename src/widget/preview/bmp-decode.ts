// Decodes the widget's images: base64 of an 8-bit, uncompressed BMP with a grey palette.

export interface GreyImage {
	width: number;
	height: number;
	/** Row-major from the top left, 0..255. */
	pixels: Uint8Array;
}

export function decodeBmp(base64: string): GreyImage | null {
	let bytes: Uint8Array;
	try {
		bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
	} catch {
		return null;
	}
	if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) return null;
	const view = new DataView(bytes.buffer);
	const offset = view.getUint32(10, true);
	const palette = 14 + view.getUint32(14, true);
	const width = view.getInt32(18, true);
	const signed = view.getInt32(22, true);
	const height = Math.abs(signed);
	const stride = (width + 3) & ~3;
	if (view.getUint16(28, true) !== 8 || width <= 0 || width > 576 || height > 288) return null;
	if (offset + stride * height > bytes.length) return null;
	const pixels = new Uint8Array(width * height);
	for (let y = 0; y < height; y += 1) {
		// A positive height means the rows are stored bottom-up.
		const row = offset + (signed > 0 ? height - 1 - y : y) * stride;
		for (let x = 0; x < width; x += 1) pixels[y * width + x] = bytes[palette + bytes[row + x] * 4 + 1] ?? 0;
	}
	return { width, height, pixels };
}
