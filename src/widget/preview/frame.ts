// One Dashboard view as pixels: the static layout filled with a Worker response. Pure.
// Loaded with import() so that it and the glyph data are not part of the startup bundle.
import {
	CANVAS,
	containerFields,
	WIDGET_LAYOUT,
	type TextBox,
	type WidgetResponse,
	type WidgetViewMode,
} from '../../../server/shared/widget';
import { decodeBmp } from './bmp-decode';
import { drawLine, LINE_PX, wrapText } from './text-layout';

export interface Frame {
	width: number;
	height: number;
	/** Green channel per pixel, 0 = unlit. */
	pixels: Uint8Array;
}

/** What a glyph step 1..9 becomes at textColor 0..4, and the greys of those steps (measured in the simulator). */
const GREY_LADDER = [0, 96, 131, 157, 179, 197, 214, 230, 244, 255];
const TEXT_COLOR_STEPS = [
	[0, 0, 0, 0, 0, 1, 1, 1, 1, 2],
	[0, 0, 1, 1, 1, 2, 2, 3, 3, 4],
	[0, 0, 1, 1, 2, 3, 3, 4, 4, 5],
	[0, 0, 1, 2, 3, 4, 4, 5, 6, 7],
	[0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
];

type Plot = (x: number, y: number, grey: number) => void;

function drawText(box: TextBox, content: string, plot: Plot): void {
	if (!content.trim()) return;
	const { width, height } = box;
	const steps = TEXT_COLOR_STEPS[box.textColor] ?? TEXT_COLOR_STEPS[4];
	const lines = wrapText(content, width).slice(0, Math.max(1, Math.floor(height / LINE_PX)));
	lines.forEach((line, row) => {
		drawLine(line, (x, y, step) => {
			const grey = GREY_LADDER[steps[step]];
			if (grey && x < width) plot(box.xPosition + x, box.yPosition + row * LINE_PX + y, grey);
		});
	});
}

export function renderFrame(response: WidgetResponse, mode: WidgetViewMode): Frame {
	const { width, height } = CANVAS[mode];
	const pixels = new Uint8Array(width * height);
	const plot: Plot = (x, y, grey) => {
		if (x >= 0 && y >= 0 && x < width && y < height) pixels[y * width + x] = grey;
	};
	const fields = containerFields();
	const layout = WIDGET_LAYOUT[mode];
	for (const box of layout.imageObject) {
		const image = decodeBmp(response[fields[box.containerName]]);
		image?.pixels.forEach((grey, i) => {
			plot(box.xPosition + (i % image.width), box.yPosition + Math.floor(i / image.width), grey);
		});
	}
	for (const box of layout.textObject) {
		drawText(box, response[fields[box.containerName]] ?? '', plot);
	}
	return { width, height, pixels };
}
