// Which chorus is next: this morning's, this evening's, or tomorrow morning's.
import type { Cell } from '../../../bird-of-the-day';
import { listeningWindow, sunTimes, type HourForecast, type ListeningWindow, type SunTimes } from '../../data';
import { upcomingDawn } from '../../dawn-window';

/** The evening window is the dawn rule (-45 to +75 min) around half an hour before sunset. */
const DUSK_LEAD_MS = 30 * 60_000;

export interface Chorus {
	kind: 'dawn' | 'dusk' | 'tomorrow';
	/** Of the day the chorus belongs to. */
	sun: SunTimes | null;
	window: ListeningWindow | null;
}

export function nextChorus(
	hours: readonly HourForecast[],
	cell: Cell,
	date: string,
	tz: string,
	now: number,
	mode: 'best' | 'sunrise',
): Chorus {
	const dawn = upcomingDawn(hours, cell, date, tz, now, mode);
	if (!dawn.tomorrow) return { kind: 'dawn', sun: dawn.sun, window: dawn.window };
	const today = sunTimes(date, tz, cell.lat, cell.lng);
	const dusk = today && listeningWindow(hours, today.sunset - DUSK_LEAD_MS, mode);
	if (dusk && now < dusk.end) return { kind: 'dusk', sun: today, window: dusk };
	return { kind: 'tomorrow', sun: dawn.sun, window: dawn.window };
}
