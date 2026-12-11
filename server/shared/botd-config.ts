// Every tunable of the bird-of-the-day pipeline, in one place. Pure: no I/O. The Worker resolves it
// from its env (botd-env.ts), the app uses the last config the Worker returned, and both fall back to
// DEFAULT_BOTD_CONFIG. The same config on both sides is what makes them pick the same bird.

export interface BotdConfig {
	/**
	 * Grid size in degrees (about 55 km) that places are snapped to, so that everyone in the same
	 * area gets the same bird and the same cache entries.
	 */
	cellDeg: number;
	/**
	 * Vocal score from which a bird counts as listenable (the glasses play its voice). Below:
	 * ducks, herons, cormorants, raptors, grebes and storks, which are barely vocal (default 0.2),
	 * and waders and gulls (0.35).
	 */
	minVocal: number;
	/** Vocal score of an order that is not in VOCAL_BY_ORDER. */
	defaultVocal: number;
	/** Candidates tried for a photo before the day gives up. */
	maxPhotoTries: number;
	/** Photo licences (lower case) that allow reuse with credit. */
	freeLicenses: readonly string[];
}

export const DEFAULT_BOTD_CONFIG: BotdConfig = {
	cellDeg: 0.5,
	minVocal: 0.4,
	defaultVocal: 0.2,
	maxPhotoTries: 6,
	freeLicenses: ['cc0', 'pd', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'],
};

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const inRange = (v: unknown, min: number, max: number): v is number => isNum(v) && v >= min && v <= max;
const isInt = (v: unknown, min: number, max: number): v is number => inRange(v, min, max) && Number.isInteger(v);

function validLicenses(v: unknown): v is string[] {
	return Array.isArray(v) && v.length > 0 && v.every((l) => typeof l === 'string' && /^[a-z0-9-]+$/i.test(l));
}

/** The config with `overrides` applied. A missing or invalid value keeps its default. */
export function resolveBotdConfig(overrides: Partial<BotdConfig> = {}): BotdConfig {
	const o = (overrides ?? {}) as Record<string, unknown>;
	const d = DEFAULT_BOTD_CONFIG;
	const pick = <T>(valid: boolean, value: unknown, fallback: T): T => (valid ? (value as T) : fallback);
	return {
		cellDeg: pick(inRange(o.cellDeg, 0.001, 10), o.cellDeg, d.cellDeg),
		minVocal: pick(inRange(o.minVocal, 0, 1), o.minVocal, d.minVocal),
		defaultVocal: pick(inRange(o.defaultVocal, 0, 1), o.defaultVocal, d.defaultVocal),
		maxPhotoTries: pick(isInt(o.maxPhotoTries, 1, 50), o.maxPhotoTries, d.maxPhotoTries),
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
