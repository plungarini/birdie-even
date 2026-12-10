import { MAX_LEVEL } from '../../../shared/widget';
import { Raster, circle, ellipse, encodeBmp, stroke } from '../raster';

const made = new Map<string, string>();

/** A perched bird, drawn on a 100 grid and scaled to `size`. */
function drawBird(size: number, maxLevel: number): Raster {
	const k = size / 100;
	const dot = (x: number, y: number, r: number) => circle(x * k, y * k, r * k);
	const oval = (x: number, y: number, rx: number, ry: number, angle: number) =>
		ellipse(x * k, y * k, rx * k, ry * k, angle);
	const line = (ax: number, ay: number, bx: number, by: number, w: number) =>
		stroke(ax * k, ay * k, bx * k, by * k, w * k);
	return new Raster(size, size, maxLevel)
		.paint(5, line(12, 77, 88, 77, 3))
		.paint(6, line(38, 62, 14, 74, 9))
		.paint(7, oval(47, 55, 24, 17, -0.45))
		.paint(7, dot(64, 37, 13))
		.paint(7, line(74, 36, 85, 39, 5))
		.paint(4, oval(43, 57, 15, 8, -0.55))
		.paint(0, dot(68, 34, 2.5))
		.paint(5, line(48, 70, 46, 77, 2.5))
		.paint(5, line(57, 68, 58, 77, 2.5));
}

/** The stand-in when a photo cannot be had, so that no container is ever a grey square. */
export function silhouetteBmp(size: number, maxLevel: number = MAX_LEVEL.day): string {
	const key = `${size}/${maxLevel}`;
	let bmp = made.get(key);
	if (!bmp) made.set(key, (bmp = encodeBmp(drawBird(size, maxLevel))));
	return bmp;
}
