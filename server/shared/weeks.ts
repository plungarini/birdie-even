// ISO weeks and week streaks, pure. Week keys follow the local time zone of the caller's runtime.

const DAY_MS = 86_400_000;

function pad(n: number): string {
	return n < 10 ? `0${n}` : String(n);
}

/** Local-timezone ISO week key, e.g. '2026-W50' (Monday start, week 1 contains Jan 4th). */
export function isoWeekKey(ts: number): string {
	const d = new Date(ts);
	const day = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
	const dow = (new Date(day).getUTCDay() + 6) % 7; // Monday = 0
	const thursday = day + (3 - dow) * DAY_MS;
	const year = new Date(thursday).getUTCFullYear();
	const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY_MS / 7) + 1;
	return `${year}-W${pad(week)}`;
}

/** Monotonic integer for a week key (consecutive weeks differ by 1), or null if malformed. */
export function weekOrdinal(key: string): number | null {
	const m = /^(\d{4})-W(\d{2})$/.exec(key);
	if (!m) return null;
	const year = Number(m[1]);
	const week = Number(m[2]);
	const jan4 = Date.UTC(year, 0, 4);
	const dow = (new Date(jan4).getUTCDay() + 6) % 7;
	const monday = jan4 - dow * DAY_MS + (week - 1) * 7 * DAY_MS;
	return Math.floor(monday / (7 * DAY_MS));
}

export interface WeekStreak {
	current: number;
	best: number;
}

/** Consecutive-ISO-week streaks. `current` counts only if the run includes this week or last week. */
export function weekStreak(activeWeeks: readonly string[], now: number = Date.now()): WeekStreak {
	const ords = Array.from(
		new Set(activeWeeks.map(weekOrdinal).filter((o): o is number => o !== null)),
	).sort((a, b) => a - b);
	if (ords.length === 0) return { current: 0, best: 0 };

	let best = 0;
	let run = 0;
	let prev: number | null = null;
	let lastRun = 0;
	for (const o of ords) {
		run = prev !== null && o === prev + 1 ? run + 1 : 1;
		if (run > best) best = run;
		prev = o;
		lastRun = run;
	}
	const thisWeek = weekOrdinal(isoWeekKey(now));
	const last = ords[ords.length - 1];
	const current = thisWeek !== null && last >= thisWeek - 1 ? lastRun : 0;
	return { current, best };
}

/** Sorted unique week list with `week` added. */
export function addWeek(activeWeeks: readonly string[], week: string): string[] {
	if (activeWeeks.includes(week)) return activeWeeks.slice();
	return [...activeWeeks, week].sort();
}
