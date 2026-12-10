import { describe, expect, it } from 'vitest';
import { encodeLifeBlob, MAX_LIFE_BYTES } from '../../../server/shared/widget';
import { emptyJournalStats, type JournalIndex, type JournalLifeListEntry } from '../../../src/journal/types';
import { buildLifeBlob, recentActiveDays } from '../../../src/widget/mirror/life-blob';

const at = (day: number) => new Date(2026, 11, day, 9).getTime();
const entry = (name: string, first: number, last: number): JournalLifeListEntry => ({
	scientific_name: name,
	common_name: name,
	image_url: '',
	taxonomy: null,
	firstIdentifiedAt: first,
	lastDetectedAt: last,
	detectionCount: 1,
	bestConfidence: 1,
	sessions: [],
});
const index = (species: JournalLifeListEntry[], activeWeeks: string[]): JournalIndex => ({
	schemaVersion: 1,
	sessionIds: [],
	lifeList: Object.fromEntries(species.map((s) => [s.scientific_name, s])),
	stats: { ...emptyJournalStats(), activeWeeks, points: 120 },
});

describe('buildLifeBlob', () => {
	it('counts the streak and new species of the last active week', () => {
		const species = [
			entry('Pica pica', at(1), at(1)),
			entry('Parus major', at(2), at(10)),
			entry('Erithacus rubecula', at(8), at(9)),
			entry('Turdus merula', at(9), at(11)),
		];
		const blob = buildLifeBlob(index(species, ['2026-W45', '2026-W46', '2026-W47', '2026-W49', '2026-W50']), []);
		expect(blob).toMatchObject({ count: 4, streak: 2, bestStreak: 3, lastWeek: '2026-W50', newThisWeek: 2, points: 120 });
		expect(blob.species).toEqual(['Turdus merula', 'Parus major', 'Erithacus rubecula']);
	});

	it('is all zero for a new user and fits the byte limit', () => {
		const blob = buildLifeBlob({ schemaVersion: 1, sessionIds: [], lifeList: {} }, []);
		expect(blob).toMatchObject({ count: 0, streak: 0, lastWeek: '', species: [] });
		expect(encodeLifeBlob(blob).length).toBeLessThan(MAX_LIFE_BYTES);
	});
});

describe('recentActiveDays', () => {
	it('returns 7 distinct days, newest first, and stops reading there', async () => {
		const read: string[] = [];
		const ids = Array.from({ length: 12 }, (_, i) => String(20 - i));
		const days = await recentActiveDays(ids, async (id) => {
			read.push(id);
			return id === '19' ? null : at(Number(id));
		});
		expect(days).toHaveLength(7);
		expect(days[0]).toBe('2026-12-20');
		expect(read).toHaveLength(8);
	});
});
