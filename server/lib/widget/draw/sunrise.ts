import { IMAGE_SIZES } from '../../../shared/widget';
import { Raster, circle, stroke } from '../raster';

const CX = 50;
const HORIZON = 66;
const SUN = 19;
/** Ray angles in degrees, counted from the right-hand horizon. */
const RAYS = [14, 52, 90, 128, 166];
const RAY_FROM = 27;
const RAY_TO = 38;

export interface SunriseLook {
	/** Polar night: a moon stands where the sun would rise. */
	moon?: boolean;
	maxLevel?: number;
}

function drawSun(raster: Raster): void {
	raster.paint(15, circle(CX, HORIZON, SUN));
	for (const degrees of RAYS) {
		const angle = (degrees * Math.PI) / 180;
		const x = (r: number) => CX + r * Math.cos(angle);
		const y = (r: number) => HORIZON - r * Math.sin(angle);
		raster.paint(12, stroke(x(RAY_FROM), y(RAY_FROM), x(RAY_TO), y(RAY_TO), 3));
	}
}

/** A sun half over a thin horizon, with slim rays and two lines of reflection. */
export function drawSunrise({ moon = false, maxLevel }: SunriseLook = {}): Raster {
	const { width, height } = IMAGE_SIZES.art;
	const raster = new Raster(width, height, maxLevel);
	if (moon) raster.paint(13, circle(CX, 40, 19)).paint(0, circle(CX + 10, 33, 16));
	else drawSun(raster);
	// Everything below the horizon is cut off before the water is drawn.
	return raster
		.fill(0, 0, HORIZON, width, height - HORIZON)
		.paint(15, stroke(10, HORIZON + 1, width - 10, HORIZON + 1, 3))
		.paint(9, stroke(26, 77, width - 26, 77, 2))
		.paint(6, stroke(38, 87, width - 38, 87, 2));
}
