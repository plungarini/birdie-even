// What the board fetches: the bird (kept for when upstream fails) and, if wanted, the next dawn's verdict.
import type { Cell } from '../../../bird-of-the-day';
import { lastGoodKey } from '../../cache';
import type { WidgetContext } from '../../context';
import { loadDawn, loadToday, type TodayData } from '../../data';
import { upcomingDawn } from '../../dawn-window';
import { withLastGood, type LastGood } from '../../last-good';
import { TODAY_COPY } from './config';

export type DatedBird = TodayData & { date: string };

export function loadBird(ctx: WidgetContext, cell: Cell): Promise<LastGood<DatedBird>> {
	return withLastGood<DatedBird>(lastGoodKey('today', cell, ctx.lang), async () => {
		const bird = await loadToday(ctx.env, cell, ctx.date, ctx.lang);
		return bird && { ...bird, date: ctx.date };
	});
}

/** The next dawn's verdict; nothing without a forecast. */
export async function dawnVerdict(ctx: WidgetContext, cell: Cell): Promise<string | undefined> {
	const data = await loadDawn(ctx.env, cell, ctx.date, ctx.tz);
	if (!data) return undefined;
	const { window, tomorrow } = upcomingDawn(data.hours, cell, ctx.date, ctx.tz, ctx.now, 'best');
	return window ? `${TODAY_COPY.dawn[tomorrow ? 'tomorrow' : 'today']}: ${window.level}` : undefined;
}
