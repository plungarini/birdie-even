// The next dawn worth listening to: today's until its window closes, then tomorrow's.
import type { Cell } from '../bird-of-the-day';
import { addDays, listeningWindow, localInstant, sunTimes } from './data';
import type { HourForecast, ListeningWindow, SunTimes } from './data';

export interface Dawn {
	tomorrow: boolean;
	/** Of that day; null in polar day or night. */
	sun: SunTimes | null;
	/** Null when the forecast does not reach it. */
	window: ListeningWindow | null;
}

export function upcomingDawn(
	hours: readonly HourForecast[],
	cell: Cell,
	date: string,
	tz: string,
	now: number,
	mode: 'best' | 'sunrise',
): Dawn {
	const of = (day: string, tomorrow: boolean): Dawn => {
		const sun = sunTimes(day, tz, cell.lat, cell.lng);
		// Without a sunrise, the morning is taken to start at six.
		const window = listeningWindow(hours, sun?.sunrise ?? localInstant(day, 6, tz), mode);
		return { tomorrow, sun, window };
	};
	const today = of(date, false);
	return today.window && now >= today.window.end ? of(addDays(date, 1), true) : today;
}
