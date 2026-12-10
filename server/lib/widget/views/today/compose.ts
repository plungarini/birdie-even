// The Today board: the bird of the day and the next dawn, and in Expanded the way to the next milestone.
import type { WidgetContext } from '../../context';
import { fitLines } from '../../fit';
import { noData, noLocation } from '../../message';
import { milestoneColumn } from '../../week-column';
import type { ViewResult } from '../types';
import { RARITY_TEXT, TODAY_COPY } from './config';
import { dawnVerdict, loadBird, type DatedBird } from './data';
import { heroImage } from './images';

function birdText(ctx: WidgetContext, bird: DatedBird): ViewResult['text'] {
	const fact = ctx.prefs.today.fact === '1' ? bird.fact : null;
	// Without a fact the scientific name is the body, so it is not repeated above.
	const second = bird.date === ctx.date ? fact && bird.scientificName : TODAY_COPY.earlier;
	return {
		name: bird.commonName,
		info: fitLines('info', bird.rarity && RARITY_TEXT[bird.rarity.tier], second),
		body: fact || bird.scientificName,
	};
}

export async function composeToday(ctx: WidgetContext): Promise<ViewResult> {
	if (!ctx.cell) return noLocation(ctx);
	const { data: bird, stale } = await loadBird(ctx, ctx.cell);
	if (!bird) return noData(ctx);
	const [hero, dawn] = await Promise.all([
		heroImage(ctx, bird.photoUrl),
		ctx.prefs.today.dawn === '1' ? dawnVerdict(ctx, ctx.cell) : undefined,
	]);
	const column = milestoneColumn(ctx.life, ctx.maxLevel);
	return {
		text: { ...birdText(ctx, bird), ...column.text },
		images: { art: hero.bmp, strip: column.strip },
		foot: dawn,
		attribution: hero.found ? bird.attribution : null,
		stale,
	};
}
