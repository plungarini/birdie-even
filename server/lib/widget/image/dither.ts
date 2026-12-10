/** 8x8 Bayer matrix as thresholds in (0, 1): ordered, so the same photo always gives the same pixels. */
const BAYER: Float32Array = (() => {
	let matrix = [[0]];
	for (let size = 1; size < 8; size *= 2) {
		const quad = (add: number, row: number[]) => row.map((v) => 4 * v + add);
		matrix = [
			...matrix.map((row) => [...quad(0, row), ...quad(2, row)]),
			...matrix.map((row) => [...quad(3, row), ...quad(1, row)]),
		];
	}
	return Float32Array.from(matrix.flat(), (v) => (v + 0.5) / 64);
})();

/** A fractional level to a whole one, by the threshold of its pixel. */
export const dither = (level: number, x: number, y: number): number => (level + BAYER[(y & 7) * 8 + (x & 7)]!) | 0;
