// The dawn chorus window around sunrise: the one the widget shows and the app rewards.
import { sunTimes } from './sun';
import { addDays, localDate } from './zone';

export const DAWN_BEFORE_MS = 45 * 60_000;
export const DAWN_AFTER_MS = 75 * 60_000;

export interface DawnWindow {
	/** Epoch ms. */
	start: number;
	end: number;
}

/** Window of that local date's sunrise; null when the sun does not rise. */
export function dawnWindowOn(date: string, tz: string, lat: number, lng: number): DawnWindow | null {
	const sun = sunTimes(date, tz, lat, lng);
	return sun && { start: sun.sunrise - DAWN_BEFORE_MS, end: sun.sunrise + DAWN_AFTER_MS };
}

/** True when `at` falls in a dawn window. Tomorrow's can open before midnight at high latitudes. */
export function isDawnAt(at: number, tz: string, lat: number, lng: number): boolean {
	const today = localDate(at, tz);
	return [today, addDays(today, 1)].some((date) => {
		const window = dawnWindowOn(date, tz, lat, lng);
		return window !== null && at >= window.start && at <= window.end;
	});
}
