// Data table: canvas, container geometry and brightness, limits.
import type { ImageField, TextField } from './types';

export const CANVAS = {
	card: { width: 352, height: 288 },
	expanded: { width: 576, height: 288 },
} as const;

/** The device's line pitch. The left and right columns put their rows on this grid from y 58: 58, 85, 112, 139. */
export const LINE_HEIGHT = 27;
export const MARGIN = 8;

/**
 * The footer's rule: this many `─`, each advancing 20 px. The date and "N species" end where it ends, which is
 * the right margin of the Expanded canvas; the Card, narrower in the simulator, ends 20 px short of its edge.
 */
export const RULE = {
	card: { chars: 16, width: 320 },
	expanded: { chars: 28, width: 560 },
} as const;

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface TextSlotSpec extends Box {
	textColor: number;
	/** Lines that fit without a scrollbar. */
	lines: number;
}

const text = (x: number, y: number, width: number, lines: number, textColor: number): TextSlotSpec => ({
	x,
	y,
	width,
	height: lines * 28,
	lines,
	textColor,
});

/** The header's logomark ends here, the date begins. */
const DATE_X = 212;

export const TEXT_SLOTS: Record<TextField, TextSlotSpec> = {
	dateC: text(DATE_X, 8, MARGIN + RULE.card.width - DATE_X, 1, 4),
	dateE: text(DATE_X, 8, MARGIN + RULE.expanded.width - DATE_X, 1, 4),
	footC: text(MARGIN, 232, CANVAS.card.width - MARGIN, 2, 2),
	footE: text(MARGIN, 232, CANVAS.expanded.width - MARGIN, 2, 2),
	// Centred lines of a status screen, in a box centred on each view (the composer pads them with spaces; few
	// spaces keep the default text, the app's tagline, under its 32 bytes), below the
	// art and strip images, which would cover the text.
	midC: text(44, 162, 264, 2, 3),
	midE: text(156, 162, 264, 2, 3),
	// `info` follows the name; when the name takes two lines the composer starts it with an empty line.
	name: text(128, 58, 212, 2, 4),
	info: text(128, 85, 212, 3, 2),
	bodyC: text(MARGIN, 176, CANVAS.card.width - 2 * MARGIN, 2, 3),
	bodyE: text(MARGIN, 176, CANVAS.expanded.width - 2 * MARGIN, 2, 3),
	side: text(372, 58, 192, 2, 4),
	sideDim: text(372, 139, 192, 1, 2),
};

export const IMAGE_SLOTS: Record<ImageField, Box> = {
	logoL: { x: MARGIN, y: 8, width: 100, height: 28 },
	logoR: { x: MARGIN + 100, y: 8, width: 100, height: 28 },
	art: { x: MARGIN, y: 58, width: 100, height: 100 },
	strip: { x: 372, y: 109, width: 100, height: 32 },
};

export const IMAGE_SIZES = Object.fromEntries(
	Object.entries(IMAGE_SLOTS).map(([field, { width, height }]) => [field, { width, height }]),
) as Record<ImageField, { width: number; height: number }>;

/** The Card's parked containers: out of the way, showing nothing. */
export const PARK_IMAGE_SIZE = { width: 20, height: 20 } as const;
export const PARK_TEXT_SIZE = { width: 20, height: 28 } as const;

export const PHOTO_RADIUS = 6;
/** Highest of the 16 grey levels a picture uses, by daypart. The logomark, being text, is not dimmed. */
export const MAX_LEVEL = { day: 15, night: 9 } as const;

export const MAX_TEXT_BYTES = 512;
/** Limit for the text of `defaultData` and of the initial layout. */
export const MAX_DEFAULT_TEXT_BYTES = 32;

/** What an unused text slot is sent as. */
export const BLANK_TEXT = ' ';
