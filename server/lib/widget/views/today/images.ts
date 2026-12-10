import { IMAGE_SIZES } from '../../../../shared/widget';
import type { WidgetContext } from '../../context';
import { heroSpec, photoBmp, silhouetteBmp } from '../../image';

/** The bird's photo, or the silhouette while it cannot be had (`found` then false). */
export async function heroImage(ctx: WidgetContext, url: string): Promise<{ bmp: string; found: boolean }> {
	const bmp = await photoBmp(url, heroSpec(ctx.maxLevel), ctx.decode, ctx.env.BIRDIE_CONTACT);
	return bmp
		? { bmp, found: true }
		: { bmp: silhouetteBmp(IMAGE_SIZES.art.width, ctx.maxLevel), found: false };
}
