import { IMAGE_SIZES } from '../../../shared/widget';
import { Raster, arc, circle, ringShape } from '../raster';
import { drawNumber, numberWidth } from './digits';

const R = 43;
/** What fits inside the ring: the inner diameter less a little air. */
const INSIDE = 70;

export interface RingLook {
	/** 0 to 1, clockwise from 12 o'clock. */
	progress: number;
	/** Shown in the middle. */
	value: number;
	maxLevel?: number;
}

/** A progress ring with its count inside. */
export function drawRing({ progress, value, maxLevel }: RingLook): Raster {
	const { width, height } = IMAGE_SIZES.art;
	const [cx, cy] = [width / 2, height / 2];
	const sweep = Math.min(1, Math.max(0, progress));
	const raster = new Raster(width, height, maxLevel).paint(4, ringShape(cx, cy, R, 3));
	if (sweep > 0) {
		const angle = sweep * 2 * Math.PI;
		raster.paint(13, arc(cx, cy, R, 7, sweep)).paint(15, circle(cx + R * Math.sin(angle), cy - R * Math.cos(angle), 5));
	}
	const digits = String(Math.max(0, Math.trunc(value))).length;
	const scale = [4, 3, 2].find((s) => numberWidth(digits, s) <= INSIDE) ?? 1;
	drawNumber(raster, value, cx, cy, scale);
	return raster;
}
