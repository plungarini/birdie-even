import { type AreaSpecies, type MixDay, planMonth, type MonthInput } from '../../../server/shared/botd-mix';

export const CELL = { lat: 44, lng: 12 };

// Passerine genera, so that every made-up species counts as listenable.
const GENERA = ['Parus', 'Turdus', 'Corvus', 'Sylvia', 'Fringilla', 'Anthus', 'Emberiza', 'Lanius'];

export function pool(everyday: number, challenge: number, long: number): AreaSpecies[] {
	const tier = (n: number, probability: number, tag: string): AreaSpecies[] =>
		Array.from({ length: n }, (_, i) => [`${GENERA[i % GENERA.length]} ${tag}${i}`, `${tag}${i}`, probability]);
	return [...tier(everyday, 0.6, 'e'), ...tier(challenge, 0.2, 'c'), ...tier(long, 0.05, 'l')];
}

export const plan = (month: string, species: AreaSpecies[], extra: Partial<MonthInput> = {}) =>
	planMonth({ cell: CELL, month, species, ...extra });

export const picks = (days: MixDay[]) => days.map((d) => d.candidates[0]);

export const MONTHS = Array.from({ length: 24 }, (_, i) => `${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
