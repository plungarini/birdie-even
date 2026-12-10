// Reads the live app state into widget values. The settings preview and the mirror both use this, so the
// preview asks the Worker for exactly what the glasses will ask.
import { currentBotdConfig } from '../../banners/bird-of-the-day/config-store';
import { getJournalState, loadSession } from '../../journal';
import type { SessionId } from '../../journal/types';
import { getPreferencesState } from '../../preferences';
import { getWidgetSettings } from '../store';
import { buildLifeBlob, recentActiveDays } from './life-blob';
import { widgetValues, type WidgetValues } from './values';

// A session's start never changes, so each record is read once per run.
const starts = new Map<SessionId, number>();

async function sessionStart(id: SessionId): Promise<number | null> {
	const known = starts.get(id);
	if (known !== undefined) return known;
	const session = await loadSession(id);
	if (!session) return null;
	starts.set(id, session.startedAt);
	return session.startedAt;
}

export async function readWidgetValues(): Promise<Partial<WidgetValues>> {
	const { hydrated, index } = getJournalState();
	const life = hydrated ? buildLifeBlob(index, await recentActiveDays(index.sessionIds, sessionStart)) : null;
	const { locationLat, locationLon, locale } = getPreferencesState().values;
	return widgetValues({
		settings: getWidgetSettings(),
		place: { lat: locationLat, lon: locationLon, locale },
		botd: currentBotdConfig(),
		timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
		life,
	});
}
