// One request to one response: run the view, cut its texts to size, add the shared header and footer.
import { measureTextWrap } from '@evenrealities/pretext';
import { BLANK_TEXT, IMAGE_SIZES, PARK_IMAGE_SIZE, TEXT_SLOTS, type WidgetResponse } from '../../shared/widget';
import type { Env } from '../../types';
import { centered, centerLone, chrome } from './chrome';
import { readContext, type WidgetContext } from './context';
import { fitLine, fitText } from './fit';
import { blankBmp } from './image';
import { noData } from './message';
import { WIDGET_VIEW_REGISTRY } from './views/registry';
import type { ViewResult, WidgetView } from './views/types';

/** `info` starts under the name: one line up when the name has one line, after an empty line when it has two. */
function infoUnder(name: string, info: string): string {
	const second = measureTextWrap(name, TEXT_SLOTS.name.width).lineCount > 1;
	return fitText(second && info.trim() ? `\n${info}` : info, 'info');
}

/** A body for one view: lines are each cut to its width, a string wraps by itself; a lone line is centred. */
function bodyFor(body: string | string[] | undefined, slot: 'bodyC' | 'bodyE'): string {
	const { width } = TEXT_SLOTS[slot];
	const fitted = Array.isArray(body) ? fitText(body.map((line) => fitLine(line, width)).join('\n'), slot) : fitText(body, slot);
	return centerLone(fitted, width);
}

function toResponse(ctx: WidgetContext, { text, mid, images, foot, attribution, stale }: ViewResult): WidgetResponse {
	const name = fitText(text.name, 'name');
	return {
		...chrome(ctx, foot, Boolean(mid)),
		midC: centered(mid, TEXT_SLOTS.midC.width),
		midE: centered(mid, TEXT_SLOTS.midE.width),
		name,
		info: infoUnder(name, text.info ?? ''),
		bodyC: bodyFor(text.body, 'bodyC'),
		bodyE: bodyFor(text.bodyWide ?? text.body, 'bodyE'),
		side: fitText(text.side, 'side'),
		sideDim: fitText(text.sideDim, 'sideDim'),
		art: images.art ?? blankBmp(IMAGE_SIZES.art),
		strip: images.strip ?? blankBmp(IMAGE_SIZES.strip),
		blank: BLANK_TEXT,
		park: blankBmp(PARK_IMAGE_SIZE),
		meta: { view: ctx.view, daypart: ctx.daypart, attribution: attribution ?? null, stale: stale ?? false },
	};
}

/** Never throws: a view that does is replaced by the "no data" screen. */
export async function composeWidget(
	env: Env,
	query: Record<string, string>,
	now: number = Date.now(),
	views: Record<string, WidgetView> = WIDGET_VIEW_REGISTRY,
): Promise<WidgetResponse> {
	const ctx = readContext(env, query, now);
	let result: ViewResult;
	try {
		result = await views[ctx.view]!.compose(ctx);
	} catch (err) {
		console.warn('[birdie-proxy] widget view failed', ctx.view, err instanceof Error ? err.message : err);
		result = noData(ctx);
	}
	return toResponse(ctx, result);
}
