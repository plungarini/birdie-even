// The bird of the day for every day of a month: a mix of everyday birds, challenges and a long shot
// or two. Pure and deterministic: the same cell, month and species give the same plan.
import { arrange, joinTo } from './arrange';
import { datesOf, previousMonth } from './calendar';
import { DEFAULT_MIX_CONFIG } from './config';
import { monthBirds } from './quota';
import { standIns } from './stand-ins';
import { tierPools } from './tiers';
import type { AreaSpecies, MixConfig, MixDay, MonthInput } from './types';

function draft(cellId: string, month: string, species: readonly AreaSpecies[], cfg: MixConfig) {
	const seed = `${cellId}|${month}`;
	const length = datesOf(month).length;
	const pools = tierPools(species, cfg);
	const birds = monthBirds(pools, length, seed, cfg);
	return { seed, pools, count: birds.length, days: arrange(birds, length, seed, cfg) };
}

export function planMonth(input: MonthInput, cfg: MixConfig = DEFAULT_MIX_CONFIG): MixDay[] {
	const { cell, month, species, previousSpecies } = input;
	const cellId = `${cell.lat},${cell.lng}`;
	const own = draft(cellId, month, species, cfg);
	if (own.count === 0) return [];
	const before = previousSpecies
		? draft(cellId, previousMonth(month), previousSpecies, cfg).days.slice(-cfg.gapDays)
		: [];
	const days = before.length ? joinTo(own.days, before, own.count, cfg) : own.days;
	return datesOf(month).map((date, i) => ({
		date,
		candidates: [days[i], ...standIns(own.pools, days, i, before, own.seed)],
	}));
}
