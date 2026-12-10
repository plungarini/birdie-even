import { getTextWidth } from '@evenrealities/pretext';
import { describe, expect, it } from 'vitest';
import {
	CANVAS,
	containerFields,
	IMAGE_SIZES,
	LINE_HEIGHT,
	PARK_IMAGE_SIZE,
	RULE,
	MARGIN,
	TEXT_SLOTS,
	WIDGET_LAYOUT,
} from '../../../server/shared/widget';

const MODES = ['card', 'expanded'] as const;
const containers = (mode: (typeof MODES)[number]) => [
	...WIDGET_LAYOUT[mode].textObject,
	...WIDGET_LAYOUT[mode].imageObject,
];

describe.each(MODES)('%s layout', (mode) => {
	const view = WIDGET_LAYOUT[mode];

	it('stays inside its canvas', () => {
		for (const box of containers(mode)) {
			expect(box.xPosition + box.width, box.containerName).toBeLessThanOrEqual(CANVAS[mode].width);
			expect(box.yPosition + box.height, box.containerName).toBeLessThanOrEqual(CANVAS[mode].height);
			expect(Math.min(box.width, box.height), box.containerName).toBeGreaterThanOrEqual(20);
		}
	});

	it('respects the container limits', () => {
		expect(view.containerTotalNum).toBe(containers(mode).length);
		expect(view.containerTotalNum).toBeLessThanOrEqual(12);
		expect(view.textObject.length).toBeLessThanOrEqual(8);
		expect(view.imageObject.length).toBeLessThanOrEqual(4);
		expect(new Set(containers(mode).map((c) => c.containerID)).size).toBe(view.containerTotalNum);
		expect(new Set(containers(mode).map((c) => c.containerName)).size).toBe(view.containerTotalNum);
		for (const c of containers(mode)) expect(c.containerName.length).toBeLessThanOrEqual(16);
	});
});

describe('card and expanded', () => {
	it('share IDs, and the same name keeps the same box size', () => {
		const card = containers('card');
		const expanded = containers('expanded');
		expect(card.map((c) => c.containerID)).toEqual(expanded.map((c) => c.containerID));
		for (const box of card.filter((c) => !/^(date|foot|mid|body)C$/.test(c.containerName))) {
			const twin = expanded.find((c) => c.containerID === box.containerID)!;
			if (box.containerName === twin.containerName) expect(box).toEqual(twin);
			else expect(box.containerName).toBe(`${twin.containerName}Card`);
		}
	});

	it('give each view its own date, footer, body and centred message', () => {
		const fields = containerFields();
		expect([fields.dateC, fields.dateE, fields.footC, fields.footE, fields.midC, fields.midE, fields.bodyC, fields.bodyE]).toEqual(['dateC', 'dateE', 'footC', 'footE', 'midC', 'midE', 'bodyC', 'bodyE']);
	});

	it('park the right column on blank fields', () => {
		const fields = containerFields();
		expect(fields.side).toBe('side');
		expect(fields.sideCard).toBe('blank');
		expect(fields.stripCard).toBe('park');
		const strip = WIDGET_LAYOUT.card.imageObject.find((b) => b.containerName === 'stripCard')!;
		expect({ width: strip.width, height: strip.height }).toEqual(PARK_IMAGE_SIZE);
	});
});

describe('header and footer', () => {
	it.each(['card', 'expanded'] as const)('end the %s date where the rule ends', (mode) => {
		expect(getTextWidth('─'.repeat(RULE[mode].chars))).toBe(RULE[mode].width);
		const date = TEXT_SLOTS[mode === 'card' ? 'dateC' : 'dateE'];
		expect(date.x + date.width).toBe(MARGIN + RULE[mode].width);
	});

	it('puts two image halves side by side', () => {
		const [left, right] = WIDGET_LAYOUT.card.imageObject;
		expect(right!.xPosition).toBe(left!.xPosition + left!.width);
		expect(right!.yPosition).toBe(left!.yPosition);
	});
});

describe('slots', () => {
	it('are tall enough for their lines', () => {
		for (const [name, spec] of Object.entries(TEXT_SLOTS)) {
			expect(spec.height, name).toBeGreaterThanOrEqual(spec.lines * LINE_HEIGHT);
		}
	});

	it('match the image containers of Expanded', () => {
		for (const box of WIDGET_LAYOUT.expanded.imageObject) {
			expect({ width: box.width, height: box.height }).toEqual(IMAGE_SIZES[box.containerName as 'art']);
		}
	});
});
