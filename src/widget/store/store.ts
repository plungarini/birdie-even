// The widget choices made in Settings. Held in memory and hydrated from bridge storage; the mirror is
// the only writer of the stored keys, so a change here is saved by whoever subscribes.
import {
	parseNotify,
	parsePrefs,
	parseViewId,
	WIDGET_STORAGE_KEYS,
	type NotifyPrefs,
	type WidgetPrefs,
	type WidgetViewId,
} from '../../../server/shared/widget';

export interface WidgetSettings {
	view: WidgetViewId;
	prefs: WidgetPrefs;
	notify: NotifyPrefs;
	/** The stored choices were read (false until then, or for good without a bridge). */
	loaded: boolean;
}

const defaults = (): WidgetSettings => ({
	view: parseViewId(null),
	prefs: parsePrefs(null),
	notify: parseNotify(null),
	loaded: false,
});

let state: WidgetSettings = defaults();
const touched = new Set<keyof WidgetSettings>();
const listeners = new Set<() => void>();

const notify = (): void => listeners.forEach((listener) => listener());

export const getWidgetSettings = (): WidgetSettings => state;

export function subscribeWidgetSettings(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function updateWidgetSettings(patch: Partial<WidgetSettings>): void {
	for (const key of Object.keys(patch) as (keyof WidgetSettings)[]) touched.add(key);
	state = { ...state, ...patch };
	notify();
}

/** Reads the stored choices. A choice already made in this run wins over the stored one. */
export async function hydrateWidgetSettings(read: (key: string) => Promise<string>): Promise<void> {
	const stored = async (key: string) => {
		try {
			return await read(key);
		} catch (err) {
			console.warn('[birdie] widget setting load failed', { key, err });
			return '';
		}
	};
	const [view, prefs, nf] = await Promise.all(
		[WIDGET_STORAGE_KEYS.view, WIDGET_STORAGE_KEYS.p, WIDGET_STORAGE_KEYS.nf].map(stored),
	);
	const loaded: WidgetSettings = {
		view: parseViewId(view),
		prefs: parsePrefs(prefs),
		notify: parseNotify(nf),
		loaded: true,
	};
	const kept = Object.fromEntries([...touched].map((key) => [key, state[key]]));
	state = { ...loaded, ...kept };
	notify();
}

/** Tests only. */
export function resetWidgetSettings(): void {
	state = defaults();
	touched.clear();
}
