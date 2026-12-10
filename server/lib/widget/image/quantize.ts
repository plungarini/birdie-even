import type { Luma } from './jpeg';

const CLIP = 0.02;
const GAMMA = 0.9;

/** Auto-levels (2 % / 98 % stretch) and gamma, as a table from luminance to a level in 0..maxLevel (1 for a fraction). */
export function levelTable({ data }: Luma, maxLevel: number): Float32Array {
	const histogram = new Uint32Array(256);
	for (let i = 0; i < data.length; i += 3) histogram[data[i]!]!++;
	const cut = (data.length / 3) * CLIP;
	let low = 0;
	let high = 255;
	for (let seen = 0; low < 255 && (seen += histogram[low]!) <= cut; low++);
	for (let seen = 0; high > 0 && (seen += histogram[high]!) <= cut; high--);
	const span = Math.max(1, high - low);
	const table = new Float32Array(256);
	for (let v = 0; v < 256; v++) table[v] = Math.min(1, Math.max(0, (v - low) / span)) ** GAMMA * maxLevel;
	return table;
}
