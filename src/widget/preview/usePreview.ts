// The latest picture of the widget: asks the Worker again shortly after anything it depends on changes.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { WidgetDaypart, WidgetResponse } from '../../../server/shared/widget';
import { config } from '../../config';
import { getJournalState, subscribeJournal } from '../../journal';
import { getPreferencesState, subscribePreferences } from '../../preferences';
import { readWidgetValues } from '../mirror';
import { getWidgetSettings, subscribeWidgetSettings } from '../store';
import { fetchWidget, previewQuery } from './fetch-widget';

const DEBOUNCE_MS = 300;

export interface Preview {
	response: WidgetResponse;
	/** The manifest's built-in content: the Worker could not be reached. */
	sample: boolean;
}

async function sampleResponse(): Promise<WidgetResponse> {
	// Fetched from the package, not imported: bundling it would ship the file twice.
	const manifest = (await (await fetch('widget/manifest.json')).json()) as { defaultData: { response: WidgetResponse } };
	return manifest.defaultData.response;
}

export function usePreview(daypart: WidgetDaypart | null): { preview: Preview | null; loading: boolean } {
	const settings = useSyncExternalStore(subscribeWidgetSettings, getWidgetSettings);
	const { values: preferences } = useSyncExternalStore(subscribePreferences, getPreferencesState);
	const journal = useSyncExternalStore(subscribeJournal, getJournalState);
	const [preview, setPreview] = useState<Preview | null>(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		const controller = new AbortController();
		const load = async () => {
			const query = previewQuery(await readWidgetValues(), daypart);
			const base = config.useLocalAnalyzeProxy ? '' : config.workerUrl;
			const live = await fetchWidget(`${base}/widget?${query}`, controller.signal);
			const next = live ? { response: live, sample: false } : { response: await sampleResponse(), sample: true };
			if (controller.signal.aborted) return;
			// A failed refresh keeps the last real answer on screen.
			setPreview((last) => (next.sample && last && !last.sample ? last : next));
			setLoading(false);
		};
		setLoading(true);
		const timer = setTimeout(() => {
			load().catch((err) => {
				console.warn('[birdie] widget preview failed', err);
				setLoading(false);
			});
		}, DEBOUNCE_MS);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [settings, preferences, journal, daypart]);

	return { preview, loading };
}
