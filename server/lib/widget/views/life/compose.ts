// The life-list ring: how close the next milestone is, and the latest species.
import { nextMilestone } from '../../../../shared/milestones';
import type { WidgetContext } from '../../context';
import { loadSpeciesPhoto, type SpeciesPhoto } from '../../data';
import { fitLines } from '../../fit';
import type { LifeNow } from '../../life-now';
import { noLife } from '../../message';
import { weekStrip } from '../../week-column';
import type { ViewResult } from '../types';
import { LIFE_COPY } from './config';
import { ringImage } from './ring';

function headline(life: LifeNow, goal: 'milestone' | 'week'): string {
	if (goal === 'week') return fitLines('name', ...LIFE_COPY.days(life.week.filter(Boolean).length));
	if (!life.count) return LIFE_COPY.first;
	const next = nextMilestone(life.count);
	return fitLines('name', ...LIFE_COPY.toGo(next - life.count, next));
}

function progressLine(life: LifeNow): string {
	if (!life.count) return LIFE_COPY.firstInfo;
	return life.newThisWeek ? LIFE_COPY.newThisWeek(life.newThisWeek) : LIFE_COPY.week(life.weekNumber);
}

const capitalised = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

/** The latest species as one line, newest first: common names where there are any. */
function latest(species: string[], found: (SpeciesPhoto | null)[]): Pick<ViewResult['text'], 'body' | 'bodyWide'> {
	const [newest, ...rest] = species.map((name, i) => capitalised(found[i]?.commonName || name));
	if (!newest) return { body: LIFE_COPY.firstBody };
	// The Card has room for the newest only; Expanded lists the latest few, newest first.
	return { body: LIFE_COPY.latest(newest), bodyWide: LIFE_COPY.latest([newest, ...rest].join(', ')) };
}

export async function composeLife(ctx: WidgetContext): Promise<ViewResult> {
	const { life, maxLevel } = ctx;
	if (!life) return noLife(ctx);
	const found = await Promise.all(life.species.map((name) => loadSpeciesPhoto(ctx.env, name, ctx.lang)));
	return {
		text: {
			name: headline(life, ctx.prefs.life.goal),
			info: progressLine(life),
			...latest(life.species, found),
			side: life.streak ? fitLines('side', ...LIFE_COPY.streak(life.streak)) : undefined,
		},
		images: { art: ringImage(life, ctx.prefs.life.goal, maxLevel), strip: life.count ? weekStrip(life, maxLevel) : undefined },
		foot: LIFE_COPY.points(life.points),
	};
}
