// How rare a species is around a cell: records of the 90 days before the local date, within 50 km,
// as the app's badges count them.
import { INAT_BASE } from '../../../shared/botd';
import { tierFromCount } from '../../../shared/rarity';
import type { RarityTier } from '../../../types';
import type { Cell } from '../../bird-of-the-day';
import { cellId, remember, widgetKey, WIDGET_TTL } from '../cache';
import { fetchJson, type ContactEnv } from './fetch-json';
import { addDays } from '../../../shared/zone';

export interface Rarity {
	tier: RarityTier;
	localCount90d: number;
}

export async function loadRarity(env: ContactEnv, taxonId: number, cell: Cell, date: string): Promise<Rarity | null> {
	const key = widgetKey('rarity', String(taxonId), cellId(cell), date);
	return remember<Rarity>(key, { found: WIDGET_TTL.day }, async () => {
		const url =
			`${INAT_BASE}/observations?taxon_id=${taxonId}&lat=${cell.lat}&lng=${cell.lng}&radius=50` +
			`&d1=${addDays(date, -90)}&per_page=0`;
		const { total_results: count } = await fetchJson<{ total_results?: number }>(url, env);
		if (typeof count !== 'number') throw new Error('rarity answer without total_results');
		return { tier: tierFromCount(count), localCount90d: count };
	});
}
