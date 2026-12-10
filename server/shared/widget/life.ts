// Codec of the LifeBlob (see types.ts): written by the phone mirror, read by the Worker. Anything
// malformed decodes to null or is dropped, so a bad stored value never breaks the widget.
import type { LifeBlob } from './types';

export const MAX_LIFE_BYTES = 400;
export const MAX_LIFE_DAYS = 7;
export const MAX_LIFE_SPECIES = 3;

const FIELD_COUNT = 8;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const WEEK = /^\d{4}-W\d{2}$/;

const whole = (value: number): number => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
const days = (list: readonly string[]): string[] => list.filter((d) => DAY.test(d)).slice(0, MAX_LIFE_DAYS);
const names = (list: readonly string[]): string[] =>
	list
		.map((name) => name.replace(/[|;]/g, ' ').trim())
		.filter(Boolean)
		.slice(0, MAX_LIFE_SPECIES);

function join(blob: LifeBlob, species: string[]): string {
	return [
		whole(blob.count),
		whole(blob.streak),
		WEEK.test(blob.lastWeek) ? blob.lastWeek : '',
		whole(blob.newThisWeek),
		days(blob.activeDays).join(','),
		species.join(';'),
		whole(blob.points),
		whole(blob.bestStreak),
	].join('|');
}

/** Under MAX_LIFE_BYTES: the oldest species names are left out if it would not fit. */
export function encodeLifeBlob(blob: LifeBlob): string {
	const species = names(blob.species);
	let text = join(blob, species);
	while (species.length > 0 && new TextEncoder().encode(text).length >= MAX_LIFE_BYTES) {
		species.pop();
		text = join(blob, species);
	}
	return text;
}

export function decodeLifeBlob(raw: string | null | undefined): LifeBlob | null {
	if (!raw || raw.length >= MAX_LIFE_BYTES) return null;
	const fields = raw.split('|');
	if (fields.length !== FIELD_COUNT) return null;
	const [count, streak, lastWeek, newThisWeek, activeDays, species, points, bestStreak] = fields;
	if (!/^\d+$/.test(count)) return null;
	return {
		count: whole(Number(count)),
		streak: whole(Number(streak)),
		lastWeek: WEEK.test(lastWeek) ? lastWeek : '',
		newThisWeek: whole(Number(newThisWeek)),
		activeDays: days(activeDays.split(',')),
		species: names(species.split(';')),
		points: whole(Number(points)),
		bestStreak: whole(Number(bestStreak)),
	};
}
