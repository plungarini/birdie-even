// Codec of the stored choices. All view prefs travel in one string, `today.fact:0|dawn.units:imperial`,
// so that a new view needs no manifest change. Only non-default values are written; anything unknown is ignored.
import { DAYPART_OPTIONS, DEFAULT_VIEW, WIDGET_VIEWS, type PrefDef } from './catalog';
import type { DaypartPref, WidgetViewId } from './types';

type Entry<V extends WidgetViewId> = Extract<(typeof WIDGET_VIEWS)[number], { id: V }>;

/** The prefs of one view, e.g. ViewPrefs<'today'> = { fact: '1' | '0'; dawn: '1' | '0' }. */
export type ViewPrefs<V extends WidgetViewId> = {
	-readonly [P in Entry<V>['prefs'][number] as P['key']]: P['options'][number]['value'];
};

export type WidgetPrefs = { [V in WidgetViewId]: ViewPrefs<V> };

const defsOf = (view: WidgetViewId): readonly PrefDef[] => WIDGET_VIEWS.find((v) => v.id === view)?.prefs ?? [];

export const parseViewId = (raw: string | null | undefined): WidgetViewId =>
	WIDGET_VIEWS.find((v) => v.id === raw)?.id ?? DEFAULT_VIEW;

export const parseDaypartPref = (raw: string | null | undefined): DaypartPref =>
	DAYPART_OPTIONS.find((o) => o.value === raw)?.value ?? 'auto';

/** Every view's prefs, defaults filled in. */
export function parsePrefs(raw: string | null | undefined): WidgetPrefs {
	const stored = new Map<string, string>();
	for (const part of (raw ?? '').split('|')) {
		const at = part.indexOf(':');
		if (at > 0) stored.set(part.slice(0, at), part.slice(at + 1));
	}
	const read = (view: WidgetViewId, def: PrefDef) => {
		const value = stored.get(`${view}.${def.key}`);
		return def.options.some((o) => o.value === value) ? value : def.default;
	};
	return Object.fromEntries(
		WIDGET_VIEWS.map(({ id }) => [id, Object.fromEntries(defsOf(id).map((d) => [d.key, read(id, d)]))]),
	) as unknown as WidgetPrefs;
}

export function serializePrefs(prefs: WidgetPrefs): string {
	const parts: string[] = [];
	for (const { id } of WIDGET_VIEWS) {
		const values = prefs[id] as Record<string, string>;
		for (const def of defsOf(id)) {
			if (values[def.key] !== def.default) parts.push(`${id}.${def.key}:${values[def.key]}`);
		}
	}
	return parts.join('|');
}
