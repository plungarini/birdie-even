import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heroSpec, renderPhoto } from '../../../../server/lib/widget/image';

const robin = new Uint8Array(readFileSync(new URL('../../../fixtures/robin-75.jpg', import.meta.url)));
const sha = (bytes: Uint8Array) => createHash('sha1').update(bytes).digest('hex');
const at = (pixels: Uint8Array, x: number, y: number) => pixels[y * 100 + x]!;

describe('renderPhoto', () => {
	const day = renderPhoto(robin, heroSpec());

	it('fills the slot with a stable, well spread set of the 16 levels', () => {
		expect(day).toHaveLength(100 * 100);
		expect(Math.max(...day)).toBe(15);
		expect(new Set(day).size).toBeGreaterThan(10);
		expect(sha(day)).toBe(sha(renderPhoto(robin, heroSpec())));
		expect(sha(day)).toMatchSnapshot();
	});

	it('leaves the four corners unlit', () => {
		for (const [x, y] of [[0, 0], [99, 0], [0, 99], [99, 99]] as const) expect(at(day, x, y)).toBe(0);
		expect(at(day, 50, 0)).toBeGreaterThan(0);
	});

	it('caps the night levels', () => {
		expect(Math.max(...renderPhoto(robin, heroSpec(9)))).toBe(9);
	});

	it('centres a native size photo in a black border', () => {
		const native = renderPhoto(robin, heroSpec(15, 75));
		expect(at(native, 11, 50)).toBe(0);
		expect(at(native, 87, 50)).toBe(0);
		expect(at(native, 12, 50)).toBeGreaterThan(0);
		expect(at(native, 86, 50)).toBeGreaterThan(0);
	});

	it('throws on something that is not a JPEG', () => {
		expect(() => renderPhoto(new Uint8Array([1, 2, 3]), heroSpec())).toThrow();
	});
});
