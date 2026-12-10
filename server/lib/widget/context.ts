// The query of GET /widget as the views see it. A missing or garbled value falls back to its default.
import {
	decodeLifeBlob,
	MAX_LEVEL,
	parseDaypartPref,
	parsePrefs,
	parseViewId,
	PREVIEW_TIME_PARAM,
	type WidgetDaypart,
	type WidgetPrefs,
	type WidgetViewId,
} from '../../shared/widget';
import type { Env } from '../../types';
import type { Cell } from '../bird-of-the-day';
import { localDate } from './data';
import { resolveDaypart } from './daypart';
import { decodeBudget, type DecodeBudget } from './image';
import { currentLife, type LifeNow } from './life-now';

/** How far from now the preview may ask to be rendered. */
const MAX_PREVIEW_SHIFT_MS = 36 * 3_600_000;

export interface WidgetContext {
	env: Env;
	view: WidgetViewId;
	prefs: WidgetPrefs;
	/** Null until the phone has mirrored a location. */
	cell: Cell | null;
	lang: string;
	/** A zone `Intl` knows. */
	tz: string;
	now: number;
	/** Local date of `now`. */
	date: string;
	daypart: WidgetDaypart;
	/** Brightest grey of this daypart's images. */
	maxLevel: number;
	/** Null until the phone has mirrored the life list. */
	life: LifeNow | null;
	/** Shared by everything one request composes. */
	decode: DecodeBudget;
}

function parseCell(raw: string | undefined): Cell | null {
	const match = /^(-?\d{1,2}(?:\.\d{1,6})?),(-?\d{1,3}(?:\.\d{1,6})?)$/.exec(raw ?? '');
	if (!match) return null;
	const [lat, lng] = [Number(match[1]), Number(match[2])];
	return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

function parseZone(raw: string | undefined): string {
	if (!raw || raw.length > 64) return 'UTC';
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: raw });
		return raw;
	} catch {
		return 'UTC';
	}
}

function previewTime(raw: string | undefined, now: number): number {
	const at = raw ? Date.parse(raw) : NaN;
	return Math.abs(at - now) <= MAX_PREVIEW_SHIFT_MS ? at : now;
}

export function readContext(env: Env, query: Record<string, string>, realNow: number): WidgetContext {
	const cell = parseCell(query.cell);
	const tz = parseZone(query.tz);
	const now = previewTime(query[PREVIEW_TIME_PARAM], realNow);
	const date = localDate(now, tz);
	const daypart = resolveDaypart(parseDaypartPref(query.dp), cell, tz, now);
	const blob = decodeLifeBlob(query.life);
	return {
		env,
		view: parseViewId(query.view),
		prefs: parsePrefs(query.p),
		cell,
		lang: /^[a-z]{2,3}$/.test(query.lang ?? '') ? query.lang! : 'en',
		tz,
		now,
		date,
		daypart,
		maxLevel: MAX_LEVEL[daypart],
		life: blob ? currentLife(blob, date) : null,
		decode: decodeBudget(),
	};
}
