// Bird of the day: the selection rules, shared by the worker and the app's local fallback, so both
// arrive at the same bird. Pure code, no I/O and no storage: the same cell and date give the same
// bird everywhere.
//
// No repeats without storage: time is cut into cycles of cfg.cycleDays, and a cycle's days are distinct
// species, so a bird cannot come back inside its cycle. A cycle's season and data cutoff are fixed
// by its first days, so its pool does not move. Two regimes keep the neighbouring cycles apart:
//
//   Balanced cell (both halves below can fill a cycle with listenable birds, the normal case).
//   Every species belongs to one of two halves (hash of cell + species). Even cycles draw from one
//   half, odd cycles from the other, so a bird returns after cycleDays + 1 days at the earliest.
//
//   Sparse cell (a half has fewer than cycleDays listenable birds). A cycle cannot be filled from
//   one half, and repeating a bird inside the cycle, or filling it with ducks and raptors, is worse
//   than reusing a bird of the neighbouring cycle. So a cycle takes its own half first and tops up
//   from the other half, listenable birds before quiet ones. Birds that appear in two neighbouring
//   cycles are kept cycleDays apart by a cell-wide phase (see orderForDay). Where fewer than
//   cycleDays birds are known at all, the cycle is shortened to the number of birds.
import type { BotdConfig } from './botd-config';
import { VOCAL_BY_ORDER } from './botd-taxonomy';
import { isFeral } from './feral';

export const INAT_BASE = 'https://api.inaturalist.org/v1';

export interface Cell {
	lat: number;
	lng: number;
}

export interface Photo {
	url: string;
	attribution: string | null;
	license: string;
}

export interface PoolBird {
	id: number;
	name: string;
	/** English name: the pool is fetched with locale=en so that it matches the classifier list. */
	common: string;
	count: number;
	/** Sound observations in the wider region. */
	sounds: number;
	vocal: number;
	photo: Photo | null; // the default photo, when freely licensed
}

export interface Pool {
	radius: number;
	birds: PoolBird[];
}

export interface InatPhoto {
	medium_url?: string;
	url?: string;
	attribution?: string;
	license_code?: string | null;
}

export interface SpeciesCounts {
	results: Array<{
		count: number;
		taxon?: {
			id: number;
			name: string;
			rank?: string;
			ancestor_ids?: number[];
			preferred_common_name?: string;
			default_photo?: InatPhoto | null;
		};
	}>;
}

export interface TaxonResponse {
	results?: Array<{
		preferred_common_name?: string;
		taxon_photos?: Array<{ photo?: InatPhoto }>;
	}>;
}

export function snapToCell(lat: number, lng: number, cfg: BotdConfig): Cell {
	const snap = (v: number) => Math.round(v / cfg.cellDeg) * cfg.cellDeg || 0;
	return { lat: snap(lat), lng: snap(lng) };
}

// FNV-1a with a murmur finaliser (plain FNV mixes similar strings poorly).
function hash(text: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return (h ^ (h >>> 16)) >>> 0;
}

const uniform = (text: string) => (hash(text) + 0.5) / 2 ** 32;

// A photo is usable when its licence allows reuse and we can credit it as the licence asks.
export function freePhoto(photo: InatPhoto | null | undefined, cfg: BotdConfig): Photo | null {
	const license = photo?.license_code?.toLowerCase();
	const url = photo?.medium_url ?? photo?.url?.replace('/square.', '/medium.');
	if (!url || !license || !cfg.freeLicenses.includes(license)) return null;
	const attribution = photo?.attribution || null;
	if (!attribution && license !== 'cc0' && license !== 'pd') return null;
	return { url, attribution, license };
}

// --- classifier list -----------------------------------------------------------------

// iNaturalist names that differ from BirdNET's older taxonomy in both columns.
const ALIASES: Record<string, string> = {
	'Ardea ibis': 'Bubulcus ibis',
	'Astur gentilis': 'Accipiter gentilis',
};

const normalise = (name: string) => name.toLowerCase().replace(/-/g, ' ');

/** Matches by scientific name, else by English name (which survives genus renames). */
export function classifierFilter(labels: string): (bird: PoolBird) => boolean {
	const scientific = new Set<string>();
	const english = new Set<string>();
	for (const line of labels.split('\n')) {
		const at = line.indexOf('_');
		scientific.add(line.slice(0, at));
		english.add(normalise(line.slice(at + 1)));
	}
	return (bird) => scientific.has(ALIASES[bird.name] ?? bird.name) || english.has(normalise(bird.common));
}

// --- cycle and queries ---------------------------------------------------------------

export function cycleOf(date: string, cfg: BotdConfig) {
	const dayNumber = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
	const index = Math.floor(dayNumber / cfg.cycleDays);
	const start = index * cfg.cycleDays;
	const iso = (day: number) => new Date(day * 86_400_000).toISOString();
	return {
		index,
		/** Days since the start of the cycle, 0..cycleDays - 1. */
		position: dayNumber - start,
		/** Days since 1970-01-01: a clock that runs on across cycles. */
		dayNumber,
		/** Season of the middle of the cycle, 1..12. */
		month: Number(iso(start + 15).slice(5, 7)),
		/** Only records uploaded before this day count, so later uploads cannot move the pool. */
		cutoff: `${iso(start).slice(0, 7)}-01`,
	};
}

export type Cycle = ReturnType<typeof cycleOf>;

const countsBase = (cell: Cell, cycle: Cycle) =>
	`${INAT_BASE}/observations/species_counts?iconic_taxa=Aves&quality_grade=research` +
	`&lat=${cell.lat}&lng=${cell.lng}&created_d2=${cycle.cutoff}&locale=en`;

/** Records of the cycle's month and its neighbours, any year. */
export function countsUrl(cell: Cell, cycle: Cycle, radius: number, cfg: BotdConfig, introduced = false): string {
	const month = cycle.month;
	const months = [((month + 10) % 12) + 1, month, (month % 12) + 1].join(',');
	const base = `${countsBase(cell, cycle)}&month=${months}&radius=${radius}`;
	return introduced
		? `${base}&introduced=true&per_page=${cfg.introducedPerPage}`
		: `${base}&per_page=${cfg.speciesPerPage}`;
}

export function soundsUrl(cell: Cell, cycle: Cycle, cfg: BotdConfig): string {
	return `${countsBase(cell, cycle)}&sounds=true&radius=${cfg.soundRadiusKm}&per_page=${cfg.speciesPerPage}`;
}

// --- pool ----------------------------------------------------------------------------

export function listenableCount(all: SpeciesCounts, cfg: BotdConfig): number {
	return all.results.filter(
		(r) => r.count >= cfg.minCount && (vocalOf(r.taxon?.ancestor_ids, cfg) ?? 0) >= cfg.minVocal,
	).length;
}

/** True when the area has enough listenable birds, false: search wider. */
export const wideEnough = (all: SpeciesCounts, cfg: BotdConfig) => listenableCount(all, cfg) >= cfg.wantedListenable;

function vocalOf(ancestors: number[] | undefined, cfg: BotdConfig): number {
	for (const id of ancestors ?? []) if (id in VOCAL_BY_ORDER) return VOCAL_BY_ORDER[id];
	return cfg.defaultVocal;
}

export function buildPool(
	radius: number,
	all: SpeciesCounts,
	introducedCounts: SpeciesCounts,
	soundCounts: SpeciesCounts,
	cfg: BotdConfig,
): Pool {
	const introduced = new Map(introducedCounts.results.map((r) => [r.taxon?.id, r.count]));
	const sounds = new Map(soundCounts.results.map((r) => [r.taxon?.id, r.count]));
	const birds: PoolBird[] = [];
	for (const { count, taxon } of all.results) {
		if (!taxon || taxon.rank !== 'species' || taxon.name.includes('×') || count < cfg.minCount) continue;
		if (isFeral(taxon.name, count, introduced.get(taxon.id) ?? 0)) continue;
		birds.push({
			id: taxon.id,
			name: taxon.name,
			common: taxon.preferred_common_name || taxon.name,
			count,
			sounds: sounds.get(taxon.id) ?? 0,
			vocal: vocalOf(taxon.ancestor_ids, cfg),
			photo: freePhoto(taxon.default_photo, cfg),
		});
	}
	birds.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
	return { radius, birds };
}

// --- schedule ------------------------------------------------------------------------

/** How much a bird is worth offering: voice, sound records, local records, and not too everyday. */
function weighting(birds: PoolBird[], cfg: BotdConfig): (bird: PoolBird) => number {
	const maxCount = birds[0].count; // birds are sorted by count
	const maxSounds = Math.max(1, ...birds.map((b) => b.sounds));
	const everyday = birds[Math.floor(birds.length * cfg.everydayShare)]?.count ?? maxCount;
	const soundless = cfg.soundlessWeight;
	return (b) =>
		b.vocal ** 2 *
		(soundless + (1 - soundless) * (Math.log1p(b.sounds) / Math.log1p(maxSounds))) *
		(Math.log1p(b.count) / Math.log1p(maxCount)) ** 2 *
		(b.count > everyday ? cfg.everydayWeight : 1);
}

/**
 * The birds to try for a date, best first: the day's own bird, then stand-ins.
 *
 * A cycle's birds are chosen, then laid out over its days:
 *
 * 1. Candidates. A bird is offered in the cycle of its own half. The listenable birds that are
 *    likely to be found come first, then the rest of the half, each group in weighted random order
 *    (weighted sampling without replacement, seeded by cycle and cell). The first cycleDays are
 *    the cycle's roster, the others are stand-ins for days whose bird has no usable photo.
 * 2. Sparse cells. When a half has fewer than cycleDays listenable birds, the cycle cannot be
 *    filled from its own half without repeating a bird or settling for quiet ones. The candidates
 *    then continue with the other half: its listenable birds first, then the quiet birds of the
 *    own half and then of the other half. Quiet birds are only reached when listenable birds of
 *    both halves together do not fill the cycle.
 * 3. Layout. Balanced cells shuffle the roster per cycle, which is fine because neighbouring
 *    cycles never share a bird. Sparse cells share birds between neighbours, so a bird must sit at
 *    about the same place in every cycle it appears in: the roster is sorted by a phase that only
 *    depends on cell and species. A bird that is in the roster of two neighbouring cycles then
 *    returns after cycleDays days give or take the difference of its rank in the two rosters
 *    (about 22 days at worst on the synthetic pools of scripts/botd-invariants.ts). Placing the
 *    topped-up birds late in the cycle instead would protect only against the previous cycle: a
 *    bird at the end of this cycle comes back at the start of the next one (1 to 5 days there).
 *    Stand-ins (the candidates after the day's own bird, for a day whose bird has no free photo)
 *    follow the same idea in sparse cells: the listenable bird outside the roster whose phase is
 *    closest to the day's slot, so that it too stays about cycleDays from its next appearance.
 * 4. Short pools. When fewer than cycleDays birds are known, the roster is all of them and the
 *    cycle shortens to that number: day n takes roster slot (day number mod n). Every bird then
 *    returns after exactly n days, the longest gap that many birds allow.
 *
 * Determinism: only the pool, the cell and the date matter.
 */
export function orderForDay(
	cell: Cell,
	date: string,
	pool: Pool,
	recognised: (bird: PoolBird) => boolean,
	cfg: BotdConfig,
): PoolBird[] {
	const { cycleDays } = cfg;
	const isListenable = (bird: PoolBird) => bird.vocal >= cfg.minVocal;
	const cycle = cycleOf(date, cfg);
	const cellId = `${cell.lat},${cell.lng}`;
	const known = pool.birds.filter(recognised);
	// Without any bird the classifier can name nothing can be played, so offer the pool as it is.
	const birds = known.length ? known : pool.birds;
	if (birds.length === 0) return [];

	const weight = weighting(birds, cfg);
	// Weighted sampling without replacement (the Efraimidis-Spirakis keys).
	const drawn = (list: PoolBird[]) =>
		list
			.map((b) => [Math.log(uniform(`${cycle.index}|${cellId}|${b.name}`)) / weight(b), b] as const)
			.sort((a, b) => b[0] - a[0])
			.map(([, b]) => b);
	// Likely to be found: leave the rarest listenable birds out, as long as a cycle stays full.
	const candidates = (list: PoolBird[]) => {
		const listenable = list.filter(isListenable); // sorted by count
		const findable = listenable.slice(0, Math.max(cycleDays, Math.ceil(listenable.length * cfg.findableShare)));
		const taken = new Set(findable);
		return { findable: drawn(findable), rest: drawn(list.filter((b) => !taken.has(b))) };
	};

	const halves: PoolBird[][] = [[], []];
	for (const b of birds) halves[hash(`${cellId}|${b.name}`) & 1].push(b);
	const balanced = halves.every((half) => half.filter(isListenable).length >= cycleDays);
	const own = candidates(halves[cycle.index & 1]);
	let ranked = [...own.findable, ...own.rest];
	if (!balanced) {
		const other = candidates(halves[1 - (cycle.index & 1)]);
		ranked = [...own.findable, ...other.findable, ...own.rest, ...other.rest];
	}

	const roster = ranked.slice(0, cycleDays);
	const reserve = ranked.slice(cycleDays);
	const phase = (b: PoolBird) => hash(`phase|${cellId}|${b.name}`);
	const layout = balanced ? (b: PoolBird) => hash(`order|${cycle.index}|${cellId}|${b.name}`) : phase;
	const laidOut = roster
		.map((b) => [layout(b), b] as const)
		.sort((a, b) => a[0] - b[0])
		.map(([, b]) => b);
	// A full roster is read by cycle position (day number mod cycleDays); a short one wraps sooner.
	const slot = cycle.dayNumber % laidOut.length;
	const day = rotate(laidOut, slot);
	if (balanced) return [day[0], ...rotate(reserve, cycle.position), ...day.slice(1)];

	// A stand-in takes the day's place in the layout: the listenable bird whose phase lies closest
	// to the day's slot, so that it stays about cycleDays away from its own appearance in the
	// neighbouring cycle. (Taking the next best bird of the ranking could put it at any place there.)
	const placeOf = (b: PoolBird) => laidOut.filter((r) => phase(r) < phase(b)).length;
	const distance = (b: PoolBird) => Math.abs(placeOf(b) - slot); // not circular: day 30 and day 0 are neighbours
	const standIns = reserve
		.map((b) => [isListenable(b) ? 0 : 1, distance(b), b] as const)
		.sort((a, b) => a[0] - b[0] || a[1] - b[1])
		.map(([, , b]) => b);
	return [day[0], ...standIns, ...day.slice(1)];
}

function rotate<T>(list: T[], by: number): T[] {
	if (list.length === 0) return list;
	const at = by % list.length;
	return list.slice(at).concat(list.slice(0, at));
}

/**
 * The first candidate with a usable photo, with its name in the requested language.
 * `loadTaxon` returns null when the taxon request fails.
 */
export async function describeFirst(
	order: PoolBird[],
	lang: string,
	loadTaxon: (id: number) => Promise<TaxonResponse | null>,
	cfg: BotdConfig,
): Promise<{ bird: PoolBird; photo: Photo; common: string } | null> {
	for (const bird of order.slice(0, cfg.maxPhotoTries)) {
		let photo = bird.photo;
		let common = bird.common;
		if (!photo || lang !== 'en') {
			const taxon = (await loadTaxon(bird.id))?.results?.[0];
			common = taxon?.preferred_common_name || common;
			for (const item of taxon?.taxon_photos ?? []) photo ??= freePhoto(item.photo, cfg);
		}
		if (photo) return { bird, photo, common };
	}
	return null;
}
