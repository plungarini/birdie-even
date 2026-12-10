// The ring: toward the next milestone, or the days out in the last week.
import { nextMilestone, previousMilestone } from '../../../../shared/milestones';
import { drawRing } from '../../draw';
import type { LifeNow } from '../../life-now';
import { encodeBmp } from '../../raster';

export function ringImage(life: LifeNow, goal: 'milestone' | 'week', maxLevel: number): string {
	if (goal === 'week') {
		const days = life.week.filter(Boolean).length;
		return encodeBmp(drawRing({ progress: days / life.week.length, value: days, maxLevel }));
	}
	const from = previousMilestone(life.count);
	const progress = (life.count - from) / (nextMilestone(life.count) - from);
	return encodeBmp(drawRing({ progress, value: life.count, maxLevel }));
}
