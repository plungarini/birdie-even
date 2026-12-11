// How rare a species is at a place in the week of a date, by the BirdNET area model.
import { weekOf } from '../shared/botd-mix';
import { tierFromProbability } from '../shared/rarity';
import type { RarityTier } from '../types';
import { loadSpeciesList, type SpeciesEnv } from './species-list';

export interface Rarity {
	tier: RarityTier;
}

export type RarityOf = (scientificName: string) => Rarity;

/** `date` is YYYY-MM-DD. Null when the species list cannot be had. */
export async function loadRarity(
	env: SpeciesEnv,
	place: { lat: number; lng: number },
	date: string,
): Promise<RarityOf | null> {
	const species = await loadSpeciesList(env, place, weekOf(date));
	if (!species) return null;
	const probability = new Map(species.map(([name, , p]) => [name, p]));
	return (name) => ({ tier: tierFromProbability(probability.get(name)) });
}
