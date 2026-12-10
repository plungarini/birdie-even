// The dawn chorus: when to step out and listen, and what the weather does to it.
import { lastGoodKey } from '../../cache';
import type { WidgetContext } from '../../context';
import { loadDawn, outlookAt, type DawnData } from '../../data';
import { drawSunrise } from '../../draw';
import { withLastGood } from '../../last-good';
import { noData, noLocation } from '../../message';
import { encodeBmp } from '../../raster';
import { weekStrip } from '../../week-column';
import type { ViewResult } from '../types';
import { nextChorus } from './chorus';
import { DAWN_COPY } from './config';
import { dawnText, polarOf } from './text';

export async function composeDawn(ctx: WidgetContext): Promise<ViewResult> {
	const { cell, date, tz, now } = ctx;
	if (!cell) return noLocation(ctx);
	const { data, stale } = await withLastGood<DawnData>(lastGoodKey('dawn', cell, tz), () =>
		loadDawn(ctx.env, cell, date, tz),
	);
	if (!data) return noData(ctx);
	const chorus = nextChorus(data.hours, cell, date, tz, now, ctx.prefs.dawn.window);
	// A forecast so old that it covers neither the chorus nor this hour says nothing any more.
	const outlook = outlookAt(data.hours, now);
	if (!chorus.window && !outlook) return noData(ctx);
	const polar = polarOf(ctx, cell, chorus);
	return {
		text: dawnText(ctx, polar, chorus, outlook),
		images: {
			art: encodeBmp(drawSunrise({ moon: polar === 'night', maxLevel: ctx.maxLevel })),
			strip: ctx.life?.count ? weekStrip(ctx.life, ctx.maxLevel) : undefined,
		},
		foot: DAWN_COPY.foot[chorus.kind],
		stale,
	};
}
