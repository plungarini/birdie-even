// Reads the optional BOTD_* variables of the Worker into config overrides. Unset, empty or
// unparsable variables are left out, so resolveBotdConfig keeps the default for them.
import type { BotdConfig } from './botd-config';

type NumericKey = {
	[K in keyof BotdConfig]: BotdConfig[K] extends number ? K : never;
}[keyof BotdConfig];

const NUMERIC: ReadonlyArray<readonly [string, NumericKey]> = [
	['BOTD_CYCLE_DAYS', 'cycleDays'],
	['BOTD_SOUND_RADIUS_KM', 'soundRadiusKm'],
	['BOTD_CELL_DEG', 'cellDeg'],
	['BOTD_WANTED_LISTENABLE', 'wantedListenable'],
	['BOTD_MIN_COUNT', 'minCount'],
	['BOTD_MIN_VOCAL', 'minVocal'],
	['BOTD_DEFAULT_VOCAL', 'defaultVocal'],
	['BOTD_FINDABLE_SHARE', 'findableShare'],
	['BOTD_EVERYDAY_SHARE', 'everydayShare'],
	['BOTD_EVERYDAY_WEIGHT', 'everydayWeight'],
	['BOTD_SOUNDLESS_WEIGHT', 'soundlessWeight'],
	['BOTD_MAX_PHOTO_TRIES', 'maxPhotoTries'],
	['BOTD_SPECIES_PER_PAGE', 'speciesPerPage'],
	['BOTD_INTRODUCED_PER_PAGE', 'introducedPerPage'],
];

const parts = (raw: string) =>
	raw
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);

/** Any bindings object: only its string values are read. */
export function parseBotdEnv(bindings: object): Partial<BotdConfig> {
	const env = bindings as Record<string, string | undefined>;
	const out: Partial<BotdConfig> = {};
	for (const [name, key] of NUMERIC) {
		const raw = env[name]?.trim();
		if (!raw) continue;
		const value = Number(raw);
		if (Number.isFinite(value)) out[key] = value;
	}
	const radii = parts(env.BOTD_RADII_KM ?? '').map(Number);
	if (radii.length && radii.every(Number.isFinite)) out.radiiKm = radii;
	const licenses = parts(env.BOTD_FREE_LICENSES ?? '');
	if (licenses.length) out.freeLicenses = licenses;
	return out;
}
