// The life list as the widget needs it, from the journal. Pure: sessions are read by the caller.
import type { LifeBlob } from '../../../server/shared/widget';
import { MAX_LIFE_DAYS, MAX_LIFE_SPECIES } from '../../../server/shared/widget';
import { isoWeekKey, weekOrdinal, weekStreak } from '../../../server/shared/weeks';
import { orderedLifeList } from '../../journal/selectors';
import type { JournalIndex, SessionId } from '../../journal/types';
import { localDayKey } from '../../points/rules';

/** Length of the run of consecutive weeks that ends with the last active one. */
function runEndingAtLast(weeks: readonly string[]): number {
	const ords = new Set(weeks.map(weekOrdinal).filter((o): o is number => o !== null));
	if (ords.size === 0) return 0;
	let at = Math.max(...ords);
	let run = 0;
	for (; ords.has(at); at -= 1) run += 1;
	return run;
}

/** The latest distinct local days with a saved session, newest first. `sessionIds` are newest first. */
export async function recentActiveDays(
	sessionIds: readonly SessionId[],
	startedAt: (id: SessionId) => Promise<number | null>,
): Promise<string[]> {
	const days = new Set<string>();
	for (const id of sessionIds) {
		const at = await startedAt(id);
		if (at !== null) days.add(localDayKey(at));
		if (days.size >= MAX_LIFE_DAYS) break;
	}
	return [...days].sort().reverse();
}

export function buildLifeBlob(index: JournalIndex, activeDays: string[]): LifeBlob {
	const weeks = index.stats?.activeWeeks ?? [];
	const lastWeek = [...weeks].sort()[weeks.length - 1] ?? '';
	const species = orderedLifeList(index);
	return {
		count: species.length,
		streak: runEndingAtLast(weeks),
		lastWeek,
		newThisWeek: species.filter((s) => isoWeekKey(s.firstIdentifiedAt) === lastWeek).length,
		activeDays,
		species: species.slice(0, MAX_LIFE_SPECIES).map((s) => s.scientific_name),
		points: index.stats?.points ?? 0,
		bestStreak: weekStreak(weeks).best,
	};
}
