// Every tunable of the bird-of-the-day pipeline, in one place. Pure: no I/O. The Worker resolves it
// from its env (botd-env.ts), the app uses the last config the Worker returned, and both fall back to
// DEFAULT_BOTD_CONFIG. The same config on both sides is what makes them pick the same bird.

export interface BotdConfig {
	/**
	 * Days in a cycle, and so the number of days a bird stays away at least (it returns in the other
	 * half's turn: cycleDays + 1 days at the earliest). A month: long enough to feel like variety,
	 * short enough that the season used for the pool (the middle month of the cycle) is still the
	 * season of every day in it.
	 */
	cycleDays: number;
	/** Search radii in km, tried in order until the area has enough listenable birds (wantedListenable). */
	radiiKm: readonly number[];
	/**
	 * Radius for sound observations in km. Wide because sound records are rare; they only rank
	 * species (birds recorded on sound far more often are easier to hear), they never add species.
	 */
	soundRadiusKm: number;
	/**
	 * Grid size in degrees (about 55 km) that places are snapped to, so that everyone in the same
	 * area gets the same pool, the same bird and the same cache entries.
	 */
	cellDeg: number;
	/**
	 * Listenable birds (count >= minCount, vocal >= minVocal) the area must offer before it stops
	 * widening. A full split into two halves that each fill a cycle would need about 2 * cycleDays
	 * (62) plus a margin (70), but that sends sparse places straight to 500 km. 45 (a cycle and a
	 * half) is enough for the sparse regime to top up from the other half, and keeps the pool near
	 * the user: Reykjavik stops at 150 km instead of 500 km. Counted on the raw species list, before
	 * feral and classifier filtering, so it slightly overestimates. A quality target, not a
	 * correctness requirement.
	 */
	wantedListenable: number;
	/**
	 * Research-grade records needed in the area before a species counts. 1 is enough: records are
	 * already community-verified, and the rarest 30% of listenable birds are dropped by findableShare.
	 * (It was 3; at 1 Reykjavik's quiet picks fell from 8/62 to 0.)
	 */
	minCount: number;
	/**
	 * Vocal score from which a bird counts as listenable (the glasses play its voice). Below:
	 * ducks, herons, cormorants, raptors, grebes and storks, which are barely vocal (default 0.2);
	 * waders and gulls sit exactly at the limit.
	 */
	minVocal: number;
	/** Vocal score of an order that is not in VOCAL_BY_ORDER. */
	defaultVocal: number;
	/**
	 * Share of the listenable birds, by number of local records, that is offered. The rarest are
	 * left out because they are hard to find, but never so many that a cycle cannot be filled.
	 */
	findableShare: number;
	/** The most recorded share of the known birds counts as everyday (pigeons, house sparrows). */
	everydayShare: number;
	/** Weight factor of an everyday bird: it is allowed, but not every other day. */
	everydayWeight: number;
	/** Share of the weight that a bird without any sound record keeps (1 = sound records do not matter). */
	soundlessWeight: number;
	/** Candidates tried for a photo before the day gives up. */
	maxPhotoTries: number;
	/** Species per iNaturalist request. 200 is the API default; birds beyond the 200th are not seen. */
	speciesPerPage: number;
	/** Species per request for the introduced-species list, which only needs to cover the same area. */
	introducedPerPage: number;
	/** Photo licences (lower case) that allow reuse with credit. */
	freeLicenses: readonly string[];
}

const DEFAULT_CYCLE_DAYS = 31;

export const DEFAULT_BOTD_CONFIG: BotdConfig = {
	cycleDays: DEFAULT_CYCLE_DAYS,
	radiiKm: [50, 150, 500],
	soundRadiusKm: 1000,
	cellDeg: 0.5,
	wantedListenable: 45,
	minCount: 1,
	minVocal: 0.35,
	defaultVocal: 0.2,
	findableShare: 0.7,
	everydayShare: 0.08,
	everydayWeight: 0.5,
	soundlessWeight: 0.5,
	maxPhotoTries: 6,
	speciesPerPage: 200,
	introducedPerPage: 500,
	freeLicenses: ['cc0', 'pd', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'],
};

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const inRange = (v: unknown, min: number, max: number): v is number => isNum(v) && v >= min && v <= max;
const isInt = (v: unknown, min: number, max: number): v is number => inRange(v, min, max) && Number.isInteger(v);

function validRadii(v: unknown): v is number[] {
	return (
		Array.isArray(v) &&
		v.length > 0 &&
		v.length <= 8 &&
		v.every((km, i) => inRange(km, 1, 20_000) && (i === 0 || km > v[i - 1]))
	);
}

function validLicenses(v: unknown): v is string[] {
	return Array.isArray(v) && v.length > 0 && v.every((l) => typeof l === 'string' && /^[a-z0-9-]+$/i.test(l));
}

/** The config with `overrides` applied. A missing or invalid value keeps its default. */
export function resolveBotdConfig(overrides: Partial<BotdConfig> = {}): BotdConfig {
	const o = (overrides ?? {}) as Record<string, unknown>;
	const d = DEFAULT_BOTD_CONFIG;
	const pick = <T>(valid: boolean, value: unknown, fallback: T): T => (valid ? (value as T) : fallback);
	return {
		cycleDays: pick(isInt(o.cycleDays, 2, 366), o.cycleDays, d.cycleDays),
		radiiKm: validRadii(o.radiiKm) ? [...o.radiiKm] : d.radiiKm,
		soundRadiusKm: pick(inRange(o.soundRadiusKm, 1, 20_000), o.soundRadiusKm, d.soundRadiusKm),
		cellDeg: pick(inRange(o.cellDeg, 0.001, 10) , o.cellDeg, d.cellDeg),
		wantedListenable: pick(inRange(o.wantedListenable, 1, 1000), o.wantedListenable, d.wantedListenable),
		minCount: pick(isInt(o.minCount, 0, 1000), o.minCount, d.minCount),
		minVocal: pick(inRange(o.minVocal, 0, 1), o.minVocal, d.minVocal),
		defaultVocal: pick(inRange(o.defaultVocal, 0, 1), o.defaultVocal, d.defaultVocal),
		findableShare: pick(inRange(o.findableShare, 0, 1), o.findableShare, d.findableShare),
		everydayShare: pick(inRange(o.everydayShare, 0, 1), o.everydayShare, d.everydayShare),
		// A zero weight would make every key of the weighted draw equal, so these stay above 0.
		everydayWeight: pick(inRange(o.everydayWeight, 0.01, 1), o.everydayWeight, d.everydayWeight),
		soundlessWeight: pick(inRange(o.soundlessWeight, 0.01, 1), o.soundlessWeight, d.soundlessWeight),
		maxPhotoTries: pick(isInt(o.maxPhotoTries, 1, 50), o.maxPhotoTries, d.maxPhotoTries),
		speciesPerPage: pick(isInt(o.speciesPerPage, 1, 500), o.speciesPerPage, d.speciesPerPage),
		introducedPerPage: pick(isInt(o.introducedPerPage, 1, 500), o.introducedPerPage, d.introducedPerPage),
		freeLicenses: validLicenses(o.freeLicenses) ? o.freeLicenses.map((l) => l.toLowerCase()) : d.freeLicenses,
	};
}

/** Short stable hash of a resolved config: part of every cache key, so a new config never reuses old data. */
export function botdFingerprint(cfg: BotdConfig): string {
	const text = JSON.stringify(cfg, Object.keys(cfg).sort());
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	return (h >>> 0).toString(36);
}
