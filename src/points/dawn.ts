// The dawn chorus at the user's saved place, in the phone's time zone.
import { dawnWindowOn, isDawnAt } from '../../server/shared/dawn-window';
import { localDate, localTime } from '../../server/shared/zone';

export interface SavedPlace {
	locationLat: number | null;
	locationLon: number | null;
}

function deviceZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** False without a saved place or a sunrise. */
export function isInDawnWindow(at: number, { locationLat, locationLon }: SavedPlace): boolean {
	if (locationLat === null || locationLon === null) return false;
	return isDawnAt(at, deviceZone(), locationLat, locationLon);
}

/** Clock times ('06:10') of today's window; null without a saved place or a sunrise. */
export function dawnWindowLabels(at: number, { locationLat, locationLon }: SavedPlace): { from: string; to: string } | null {
	if (locationLat === null || locationLon === null) return null;
	const tz = deviceZone();
	const window = dawnWindowOn(localDate(at, tz), tz, locationLat, locationLon);
	return window && { from: localTime(window.start, tz), to: localTime(window.end, tz) };
}
