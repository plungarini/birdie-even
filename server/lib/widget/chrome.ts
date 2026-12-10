// The header and footer every screen shares: the logomark and date on top, a rule with the context on the
// left and the species count on the right below.
import { getTextWidth } from '@evenrealities/pretext';
import { BLANK_TEXT, LOGOMARKS, RULE, TEXT_SLOTS, type ResponseField, type WidgetViewMode } from '../../shared/widget';
import type { WidgetContext } from './context';
import { fitLine } from './fit';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2026-12-10` as `Thu 10 Dec`. */
export function dateLabel(date: string): string {
	const day = new Date(`${date}T12:00:00Z`);
	return `${WEEKDAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
}

/** `left` and `right` pinned to the two ends of `width` px with spaces; `left` gives way when too long. */
export function pinned(left: string, right: string, width: number): string {
	const start = left && fitLine(left, width - getTextWidth(`  ${right}`));
	if (!right) return start;
	let gap = start ? ' ' : '';
	while (getTextWidth(`${start}${gap} ${right}`) <= width) gap += ' ';
	return `${start}${gap}${right}`;
}

/** Lines centred in `width` px with leading spaces (a text container has no alignment). */
export function centered(lines: string[] | undefined, width: number): string {
	if (!lines?.length) return BLANK_TEXT;
	return lines
		.map((line) => {
			const text = fitLine(line, width);
			return ' '.repeat(Math.max(0, Math.floor((width - getTextWidth(text)) / 2 / getTextWidth(' ')))) + text;
		})
		.join('\n');
}

/**
 * Text that is a single line, in the middle of its box: a lone line looks lost against the left edge. Text of
 * several lines is for reading and stays left. It always stands on the bottom row of the body, so that the
 * lone lines of every screen sit at the same height.
 */
export function centerLone(text: string, width: number): string {
	const lines = text.split('\n');
	const at = lines.findIndex((line) => line.trim());
	if (at < 0 || lines.slice(at + 1).some((line) => line.trim())) return text;
	const line = lines[at]!.trim();
	if (getTextWidth(line) >= width) return text;
	const centred = ' '.repeat(Math.floor((width - getTextWidth(line)) / 2 / getTextWidth(' '))) + line;
	return `\n${centred}`;
}

export function footer(mode: WidgetViewMode, left: string, right: string): string {
	const { chars, width } = RULE[mode];
	return `${'─'.repeat(chars)}\n${pinned(left, right, width) || ' '}`;
}

type ChromeField = Extract<ResponseField, 'logoL' | 'logoR' | 'dateC' | 'dateE' | 'footC' | 'footE'>;

/** `status`: the app's own header instead of the view's, for screens that show none of the view. */
export function chrome(ctx: WidgetContext, left = '', status = false): Record<ChromeField, string> {
	const date = dateLabel(ctx.date);
	const count = ctx.life ? `${ctx.life.count} species` : '';
	const logo = LOGOMARKS[status ? 'app' : ctx.view];
	return {
		logoL: logo.left,
		logoR: logo.right,
		dateC: pinned('', date, TEXT_SLOTS.dateC.width),
		dateE: pinned('', date, TEXT_SLOTS.dateE.width),
		footC: footer('card', left, count),
		footE: footer('expanded', left, count),
	};
}
