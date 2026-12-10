/** Signed distance shapes: negative inside. `box` (left, top, right, bottom) lets paint skip the rest. */
export interface Shape {
	(x: number, y: number): number;
	box?: readonly [number, number, number, number];
}

const within = (box: NonNullable<Shape['box']>, shape: Shape): Shape => Object.assign(shape, { box });
const around = (cx: number, cy: number, r: number) => [cx - r, cy - r, cx + r, cy + r] as const;

export const circle = (cx: number, cy: number, r: number): Shape =>
	within(around(cx, cy, r), (x, y) => Math.hypot(x - cx, y - cy) - r);

export const ringShape = (cx: number, cy: number, r: number, thickness: number): Shape =>
	within(around(cx, cy, r + thickness / 2), (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - thickness / 2);

/** A line with round ends. */
export function stroke(ax: number, ay: number, bx: number, by: number, width: number): Shape {
	const dx = bx - ax;
	const dy = by - ay;
	const length = dx * dx + dy * dy || 1;
	const half = width / 2;
	const box = [Math.min(ax, bx) - half, Math.min(ay, by) - half, Math.max(ax, bx) + half, Math.max(ay, by) + half] as const;
	return within(box, (x, y) => {
		const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length));
		return Math.hypot(x - ax - dx * t, y - ay - dy * t) - half;
	});
}

/** An ellipse turned by `angle` radians. Close to exact for the slender shapes used here. */
export function ellipse(cx: number, cy: number, rx: number, ry: number, angle = 0): Shape {
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	return within(around(cx, cy, Math.max(rx, ry)), (x, y) => {
		const u = ((x - cx) * cos + (y - cy) * sin) / rx;
		const v = (-(x - cx) * sin + (y - cy) * cos) / ry;
		return (Math.hypot(u, v) - 1) * Math.min(rx, ry);
	});
}

/** An arc starting at 12 o'clock and running clockwise `sweep` turns (0 to 1), with round ends. */
export function arc(cx: number, cy: number, r: number, thickness: number, sweep: number): Shape {
	const end = Math.min(1, Math.max(0, sweep)) * 2 * Math.PI;
	const cap = (a: number) => circle(cx + r * Math.sin(a), cy - r * Math.cos(a), thickness / 2);
	const [from, to] = [cap(0), cap(end)];
	return within(around(cx, cy, r + thickness / 2), (x, y) => {
		const turn = (Math.atan2(x - cx, -(y - cy)) + 2 * Math.PI) % (2 * Math.PI);
		const body = turn <= end ? Math.abs(Math.hypot(x - cx, y - cy) - r) - thickness / 2 : Infinity;
		return Math.min(body, from(x, y), to(x, y));
	});
}
