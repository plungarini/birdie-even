// Keeps the widget's bridge storage keys in step with the app for as long as it runs.
import { hydrateBotdConfig } from '../../banners/bird-of-the-day/config-store';
import { subscribeJournal } from '../../journal';
import { getJournalBridge, whenJournalBridge } from '../../journal/storage';
import { subscribePreferences } from '../../preferences';
import { hydrateWidgetSettings, subscribeWidgetSettings } from '../store';
import { readWidgetValues } from './sources';
import { createMirrorWriter } from './writer';

const BRIDGE_WAIT_MS = 60_000;

let started = false;

async function run(): Promise<void> {
	if (!(await whenJournalBridge(BRIDGE_WAIT_MS))) return;
	// The bridge is announced after the preferences are loaded (glasses-main), so they are real here.
	const bridge = getJournalBridge()!;
	await Promise.all([hydrateBotdConfig(), hydrateWidgetSettings((key) => bridge.getLocalStorage(key))]);
	const write = createMirrorWriter((key, value) => bridge.setLocalStorage(key, value));
	const sync = () => {
		void readWidgetValues()
			.then(write)
			.catch((err) => console.warn('[birdie] widget mirror failed', err));
	};
	subscribePreferences(sync);
	subscribeJournal(sync);
	subscribeWidgetSettings(sync);
	document.addEventListener('visibilitychange', sync);
	sync();
}

export function startWidgetMirror(): void {
	if (started) return;
	started = true;
	void run().catch((err) => console.warn('[birdie] widget mirror did not start', err));
}
