// One bird per area and local date, the same for everyone. There is no database: the pick is a pure
// function of (cell, date), of the BirdNET area model (rules in shared/botd-mix) and of which birds
// have a free photo; the Cache API (per data centre) only saves work.
import type { Cell } from '../shared/botd';
import { botdFingerprint, resolveBotdConfig, type BotdConfig } from '../shared/botd-config';
import { parseBotdEnv } from '../shared/botd-env';
import { DEFAULT_MIX_CONFIG, monthNumber, planMonth, previousMonth, seasonWeek, type MixBird } from '../shared/botd-mix';
import type { Env } from '../types';
import { fetchFact, type Fact } from './botd-fact';
import { cacheGet, cacheKey, cacheSet } from './cache';
import { loadSpeciesList } from './species-list';
import { findTaxon, type TaxonMatch } from './species-photo';
import { userAgent } from './user-agent';

export { snapToCell, type Cell } from '../shared/botd';

const DAY_S = 24 * 60 * 60;
const PICK_TTL_S = 3 * DAY_S;
const DEGRADED_TTL_S = 60 * 60;
const BACKOFF_S = 5 * 60; // after a failed photo lookup, leave iNaturalist alone
const RATE_LIMIT_BACKOFF_S = 15 * 60;
const DEFAULT_BOTD_VERSION = 'botd2';

export interface BotdRun {
	cfg: BotdConfig;
	/** Cache namespace, together with the config's fingerprint, so a changed config never reuses old data. */
	version: string;
	env: Env;
}

export function botdRun(env: Env): BotdRun {
	const cfg = resolveBotdConfig(parseBotdEnv(env));
	return { cfg, version: env.BOTD_VERSION?.trim() || DEFAULT_BOTD_VERSION, env };
}

export interface BirdPick {
	day: string;
	cell: Cell;
	scientificName: string;
	commonName: string;
	photoUrl: string;
	photoAttribution: string | null;
	photoLicense: string | null;
	/** Always 0: released apps require the field. */
	observationCount: number;
	fact: Fact | null;
}

export interface Stats {
	fetches: number;
	cacheOps: number;
	/** An optional upstream failed: cache the answer only briefly. */
	degraded: boolean;
	cached: boolean;
	species?: number;
}

/** The day's candidates, best first. Throws without both species lists: a partial plan would differ. */
async function candidatesFor(cell: Cell, date: string, run: BotdRun, stats: Stats): Promise<MixBird[]> {
	const month = date.slice(0, 7);
	const [species, previousSpecies] = await Promise.all(
		[month, previousMonth(month)].map((m) => loadSpeciesList(run.env, cell, seasonWeek(monthNumber(m)))),
	);
	if (!species || !previousSpecies) throw new Error('species list unavailable');
	stats.species = species.length;
	const { minVocal, defaultVocal } = run.cfg;
	const mix = { ...DEFAULT_MIX_CONFIG, minVocal, defaultVocal };
	const plan = planMonth({ cell, month, species, previousSpecies }, mix);
	return plan.find((d) => d.date === date)?.candidates ?? [];
}

type Chosen = { bird: MixBird; match: TaxonMatch; photo: NonNullable<TaxonMatch['photo']> };

// A failed lookup fails the pick: skipping that bird would give another one in another data centre.
async function firstWithPhoto(
	candidates: MixBird[],
	cell: Cell,
	lang: string,
	run: BotdRun,
	stats: Stats,
): Promise<Chosen | null> {
	const backoff = cacheKey(run.version, 'backoff', `${cell.lat},${cell.lng}`);
	if (await cacheGet<boolean>(backoff)) throw new Error('backing off after an iNaturalist failure');
	try {
		for (const bird of candidates.slice(0, run.cfg.maxPhotoTries)) {
			stats.fetches += 1;
			const match = await findTaxon(run.env, bird.name, lang, run.cfg);
			if (match?.photo) return { bird, match, photo: match.photo };
		}
		return null;
	} catch (err) {
		const limited = (err as { status?: number }).status === 429;
		await cacheSet(backoff, true, limited ? RATE_LIMIT_BACKOFF_S : BACKOFF_S);
		throw err;
	}
}

/** Null when the area has no bird to offer. Throws when an upstream cannot be reached. */
export async function pickBirdOfTheDay(
	cell: Cell,
	date: string,
	lang: string,
	run: BotdRun,
	stats: Stats,
): Promise<BirdPick | null> {
	const scope = `${run.version}-${botdFingerprint(run.cfg)}`;
	const key = cacheKey(scope, 'pick', `${cell.lat},${cell.lng}`, date, lang);
	stats.cacheOps += 1;
	const cached = await cacheGet<BirdPick>(key);
	if (cached) {
		stats.cached = true;
		return cached;
	}

	const candidates = await candidatesFor(cell, date, run, stats);
	const chosen = await firstWithPhoto(candidates, cell, lang, run, stats);
	if (!chosen) return null;
	const { bird, match, photo } = chosen;
	const pick: BirdPick = {
		day: date,
		cell,
		scientificName: bird.name,
		commonName: match.commonName || bird.common,
		photoUrl: photo.url,
		photoAttribution: photo.attribution,
		photoLicense: photo.license,
		observationCount: 0,
		fact: await fetchFact(bird.name, lang, userAgent(run.env.BIRDIE_CONTACT), stats),
	};
	stats.cacheOps += 1;
	await cacheSet(key, pick, stats.degraded ? DEGRADED_TTL_S : PICK_TTL_S);
	return pick;
}
