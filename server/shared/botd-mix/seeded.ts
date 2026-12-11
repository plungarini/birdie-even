// Seeded order without Math.random: FNV-1a with a murmur finaliser.

export function hash(text: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return (h ^ (h >>> 16)) >>> 0;
}

/** A shuffle that depends only on the seed and the names, not on the input order. */
export function seededOrder<T extends { name: string }>(list: readonly T[], seed: string): T[] {
	return list
		.map((item) => [hash(`${seed}|${item.name}`), item] as const)
		.sort((a, b) => a[0] - b[0] || (a[1].name < b[1].name ? -1 : 1))
		.map(([, item]) => item);
}
