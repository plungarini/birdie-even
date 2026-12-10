/**
 * How much of pixel `x`, `y` lies inside a `width` x `height` rectangle with corners of `radius`, 0 to 1.
 * Anti-aliased; the very corner is 0, which on the glasses is unlit and so invisible.
 */
export function roundedCover(x: number, y: number, width: number, height: number, radius: number): number {
	const dx = radius - Math.min(x + 0.5, width - x - 0.5);
	const dy = radius - Math.min(y + 0.5, height - y - 0.5);
	if (dx <= 0 || dy <= 0) return 1;
	return Math.min(1, Math.max(0, 0.5 + radius - Math.hypot(dx, dy)));
}
