// How a species count is written on the milestone card.

const numberFormat = new Intl.NumberFormat('en-US');

/** "1,234". Used for every count shown on the milestone card, aria labels included. */
export function formatCount(n: number): string {
	return numberFormat.format(n);
}

/** Count font size class by digit count, so the number always fits the ring's inner diameter. */
export function countSize(count: number): 'md' | 'sm' | 'xs' {
	const digits = String(Math.abs(Math.trunc(count))).length;
	if (digits <= 2) return 'md';
	return digits === 3 ? 'sm' : 'xs';
}
