// The value of every manifest query parameter, from the app's state. Pure.
import { snapToCell } from '../../../server/shared/botd';
import type { BotdConfig } from '../../../server/shared/botd-config';
import {
	encodeLifeBlob,
	serializeNotify,
	serializePrefs,
	type LifeBlob,
	type WidgetParam,
} from '../../../server/shared/widget';
import { languageOf, roundCoord } from '../../place';
import type { WidgetSettings } from '../store';

export type WidgetValues = Record<WidgetParam, string>;

export interface ValueSources {
	settings: WidgetSettings;
	place: { lat: number | null; lon: number | null; locale: string };
	botd: BotdConfig;
	timeZone: string;
	/** Null while the journal is not loaded: the parameter is then left out, not overwritten. */
	life: LifeBlob | null;
}

/** `lat,lng` of the Bird-of-the-day cell (rounded first, like the app's own request), '' without a location. */
export function widgetCell(lat: number | null, lon: number | null, cfg: BotdConfig): string {
	if (lat === null || lon === null) return '';
	const cell = snapToCell(roundCoord(lat), roundCoord(lon), cfg);
	return `${Number(cell.lat.toFixed(3))},${Number(cell.lng.toFixed(3))}`;
}

export function widgetValues({ settings, place, botd, timeZone, life }: ValueSources): Partial<WidgetValues> {
	return {
		view: settings.view,
		p: serializePrefs(settings.prefs),
		cell: widgetCell(place.lat, place.lon, botd),
		lang: languageOf(place.locale),
		tz: timeZone,
		nf: serializeNotify(settings.notify),
		...(life ? { life: encodeLifeBlob(life) } : {}),
	};
}
