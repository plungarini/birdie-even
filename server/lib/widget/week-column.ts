// Expanded's right column where it is about the user's own week.
import { nextMilestone } from '../../shared/milestones';
import { drawWeekStrip } from './draw';
import { fitLines } from './fit';
import type { LifeNow } from './life-now';
import { encodeBmp } from './raster';
import type { ViewResult } from './views/types';

export const weekStrip = (life: LifeNow | null, maxLevel: number): string =>
	encodeBmp(drawWeekStrip(life?.week ?? [], maxLevel));

/** The next milestone over the week's dots; nothing at all until there is a life list with a bird in it. */
export function milestoneColumn(life: LifeNow | null, maxLevel: number): { text: ViewResult['text']; strip?: string } {
	if (!life?.count) return { text: {} };
	const next = nextMilestone(life.count);
	return { text: { side: fitLines('side', `${next - life.count} to go`, `until ${next}`) }, strip: weekStrip(life, maxLevel) };
}
