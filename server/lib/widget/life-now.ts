// The mirrored life list as of the user's today: a phone that has not run for a while sends figures of
// an earlier week, which must not be shown as current.
import { isoWeekKey, weekOrdinal } from '../../shared/weeks';
import type { LifeBlob } from '../../shared/widget';
import { addDays } from './data';

export interface LifeNow {
	count: number;
	species: string[];
	points: number;
	bestStreak: number;
	/** 0 once a whole week has gone by without a session. */
	streak: number;
	/** 0 unless the last active week is this one. */
	newThisWeek: number;
	/** The seven days ending today, oldest first: whether each had a session. */
	week: boolean[];
	/** ISO week number of today. */
	weekNumber: number;
}

export function currentLife(blob: LifeBlob, date: string): LifeNow {
	const thisWeek = isoWeekKey(Date.parse(`${date}T12:00:00Z`));
	const now = weekOrdinal(thisWeek)!;
	const last = weekOrdinal(blob.lastWeek);
	const active = new Set(blob.activeDays);
	return {
		count: blob.count,
		species: blob.species,
		points: blob.points,
		bestStreak: blob.bestStreak,
		streak: last !== null && last >= now - 1 ? blob.streak : 0,
		newThisWeek: last === now ? blob.newThisWeek : 0,
		week: Array.from({ length: 7 }, (_, i) => active.has(addDays(date, i - 6))),
		weekNumber: Number(thisWeek.slice(-2)),
	};
}
