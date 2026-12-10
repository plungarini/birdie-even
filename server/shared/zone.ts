// Local dates and clock times of an IANA time zone. An unknown zone counts as UTC.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
	let found = formatters.get(tz);
	if (!found) {
		const options: Intl.DateTimeFormatOptions = {
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
		};
		try {
			found = new Intl.DateTimeFormat('en-US', { ...options, timeZone: tz });
		} catch {
			return formatter('UTC');
		}
		formatters.set(tz, found);
	}
	return found;
}

function wallClock(at: number, tz: string): Record<string, string> {
	return Object.fromEntries(formatter(tz).formatToParts(at).map((p) => [p.type, p.value]));
}

/** `YYYY-MM-DD` of an instant. */
export function localDate(at: number, tz: string): string {
	const p = wallClock(at, tz);
	return `${p.year}-${p.month}-${p.day}`;
}

/** `HH:MM` of an instant, 24 h. */
export function localTime(at: number, tz: string): string {
	const p = wallClock(at, tz);
	return `${p.hour}:${p.minute}`;
}

function offsetMs(at: number, tz: string): number {
	const p = wallClock(at, tz);
	const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
	return wall - Math.floor(at / 60_000) * 60_000;
}

/** The instant at which the zone's clock shows `hour` (0..23) on `date`. */
export function localInstant(date: string, hour: number, tz: string): number {
	const wall = Date.parse(`${date}T00:00:00Z`) + hour * 3_600_000;
	const guess = wall - offsetMs(wall, tz);
	return wall - offsetMs(guess, tz);
}

export function addDays(date: string, days: number): string {
	return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
