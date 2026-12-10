import { describe, expect, it } from 'vitest';
import { nextMilestone, previousMilestone } from '../../server/shared/milestones';

describe('milestones', () => {
	it.each([
		[0, 0, 10],
		[10, 10, 25],
		[99, 50, 100],
		[1999, 1500, 2000],
		[2000, 2000, 3000],
		[3500, 3000, 4000],
	])('brackets %i species between %i and %i', (count, previous, next) => {
		expect(previousMilestone(count)).toBe(previous);
		expect(nextMilestone(count)).toBe(next);
	});
});
