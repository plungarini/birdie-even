import { IMAGE_SIZES } from '../../../shared/widget';
import { Raster, circle, ringShape } from '../raster';

/** Puts the first dot flush with the left edge of the text above it. */
const MARGIN = 6;
/** The today ring reaches 8 px past its dot. */
const MARGIN_END = 9;

/** Seven days ending today (rightmost): a filled dot for an active day, a thin ring for a quiet one. */
export function drawWeekStrip(active: readonly boolean[], maxLevel?: number): Raster {
	const { width, height } = IMAGE_SIZES.strip;
	const raster = new Raster(width, height, maxLevel);
	const step = (width - MARGIN - MARGIN_END) / 6;
	const cy = height / 2;
	for (let i = 0; i < 7; i++) {
		const cx = MARGIN + step * i;
		const today = i === 6;
		const on = active[active.length - 7 + i] === true;
		if (on) raster.paint(15, circle(cx, cy, 5));
		else raster.paint(today ? 11 : 5, ringShape(cx, cy, 4.2, 1.6));
		if (today) raster.paint(on ? 7 : 4, ringShape(cx, cy, 7.8, 1.2));
	}
	return raster;
}
