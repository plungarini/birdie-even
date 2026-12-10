// Day or night: the user's choice, else the cell's sun, else fixed hours.
import type { DaypartPref, WidgetDaypart } from '../../shared/widget';
import type { Cell } from '../bird-of-the-day';
import { localDate, localTime, polarSun, sunTimes } from './data';

const DAY_FROM = '06:00';
const NIGHT_FROM = '20:00';

export function resolveDaypart(pref: DaypartPref, cell: Cell | null, tz: string, now: number): WidgetDaypart {
	if (pref !== 'auto') return pref;
	if (cell) {
		const date = localDate(now, tz);
		const sun = sunTimes(date, tz, cell.lat, cell.lng);
		if (sun) return now >= sun.sunrise && now < sun.sunset ? 'day' : 'night';
		const polar = polarSun(date, tz, cell.lat, cell.lng);
		if (polar) return polar;
	}
	const clock = localTime(now, tz);
	return clock >= DAY_FROM && clock < NIGHT_FROM ? 'day' : 'night';
}
