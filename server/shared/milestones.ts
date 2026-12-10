// Milestone sequence: hand-picked steps up to 2000, then every 1000.
const FIXED = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000] as const;
const STEP_AFTER_FIXED = 1000;
const LAST_FIXED = FIXED[FIXED.length - 1];

/** The first milestone above `count`. Always defined. */
export function nextMilestone(count: number): number {
	const fixed = FIXED.find((m) => m > count);
	if (fixed !== undefined) return fixed;
	return (Math.floor(count / STEP_AFTER_FIXED) + 1) * STEP_AFTER_FIXED;
}

/** The last milestone at or below `count` (0 before the first). */
export function previousMilestone(count: number): number {
	if (count >= LAST_FIXED) return Math.floor(count / STEP_AFTER_FIXED) * STEP_AFTER_FIXED;
	return [...FIXED].reverse().find((m) => m <= count) ?? 0;
}
