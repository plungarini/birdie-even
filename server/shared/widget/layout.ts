// The one static layout, as code: scripts/gen-widget.ts writes it to public/widget/layout.json.
// The Card is the left 352 px of Expanded. The right column exists in the Card too (same IDs), parked
// in a corner under its own names, because one name can only be bound to one response field.
import { IMAGE_SLOTS, PARK_IMAGE_SIZE, PARK_TEXT_SIZE, TEXT_SLOTS, type Box } from './slots';
import type { ImageField, ResponseField, TextField } from './types';

export type WidgetViewMode = 'card' | 'expanded';

export interface ImageBox {
	containerID: number;
	containerName: string;
	xPosition: number;
	yPosition: number;
	width: number;
	height: number;
}

export interface TextBox extends ImageBox {
	borderWidth: number;
	paddingLength: number;
	textColor: number;
	content: string;
}

export interface ViewLayout {
	containerTotalNum: number;
	textObject: TextBox[];
	imageObject: ImageBox[];
}

/** In container ID order; a pair is the Card's and Expanded's own field behind one ID. */
const TEXTS: readonly (TextField | Record<WidgetViewMode, TextField>)[] = [
	{ card: 'dateC', expanded: 'dateE' },
	{ card: 'footC', expanded: 'footE' },
	{ card: 'midC', expanded: 'midE' },
	'name',
	'info',
	{ card: 'bodyC', expanded: 'bodyE' },
	'side',
	'sideDim',
];
const IMAGES: readonly ImageField[] = ['logoL', 'logoR', 'art', 'strip'];

/** Containers only Expanded shows. */
const EXPANDED_ONLY: ReadonlySet<TextField | ImageField> = new Set(['side', 'sideDim', 'strip'] as const);
const PARK_TEXT_AT: Box = { x: 332, y: 260, ...PARK_TEXT_SIZE };
const PARK_IMAGE_AT: Box = { x: 332, y: 268, ...PARK_IMAGE_SIZE };

const parked = (mode: WidgetViewMode, field: TextField | ImageField): boolean =>
	mode === 'card' && EXPANDED_ONLY.has(field);

export const containerName = (mode: WidgetViewMode, field: TextField | ImageField): string =>
	parked(mode, field) ? `${field}Card` : field;

const textFields = (mode: WidgetViewMode): TextField[] => TEXTS.map((t) => (typeof t === 'string' ? t : t[mode]));

function box(containerID: number, containerName: string, { x, y, width, height }: Box): ImageBox {
	return { containerID, containerName, xPosition: x, yPosition: y, width, height };
}

function viewLayout(mode: WidgetViewMode): ViewLayout {
	const textObject = textFields(mode).map((field, i): TextBox => {
		const at = parked(mode, field) ? PARK_TEXT_AT : TEXT_SLOTS[field];
		return {
			...box(i + 1, containerName(mode, field), at),
			borderWidth: 0,
			paddingLength: 0,
			textColor: TEXT_SLOTS[field].textColor,
			content: '',
		};
	});
	const imageObject = IMAGES.map((field, i) =>
		box(TEXTS.length + i + 1, containerName(mode, field), parked(mode, field) ? PARK_IMAGE_AT : IMAGE_SLOTS[field]),
	);
	return { containerTotalNum: textObject.length + imageObject.length, textObject, imageObject };
}

export const WIDGET_LAYOUT: Record<WidgetViewMode, ViewLayout> = {
	card: viewLayout('card'),
	expanded: viewLayout('expanded'),
};

/** Container name -> response field, for every container of both views (the manifest's bindings). */
export function containerFields(): Record<string, ResponseField> {
	const fields: Record<string, ResponseField> = {};
	for (const mode of ['card', 'expanded'] as const) {
		for (const f of textFields(mode)) fields[containerName(mode, f)] = parked(mode, f) ? 'blank' : f;
		for (const f of IMAGES) fields[containerName(mode, f)] = parked(mode, f) ? 'park' : f;
	}
	return fields;
}
