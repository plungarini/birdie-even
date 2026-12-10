// One bird per area and local date, the same for everyone. There is no database: the pick is a
// pure function of (cell, date) and of upstream data frozen in the past (rules in shared/botd),
// and the Cache API (per data centre) only saves work.
import { BIRDNET_LABELS } from '../shared/birdnet-labels';
import { botdFingerprint, type BotdConfig } from '../shared/botd-config';
import {
	buildPool,
	classifierFilter,
	countsUrl,
	cycleOf,
	describeFirst,
	INAT_BASE,
	orderForDay,
	soundsUrl,
	wideEnough,
	type Cell,
	type Pool,
	type PoolBird,
	type SpeciesCounts,
	type TaxonResponse,
} from '../shared/botd';
import { trimFact } from '../shared/trim-fact';
import { cacheGet, cacheKey, cacheSet } from './cache';

export { snapToCell, type Cell } from '../shared/botd';
export { type BotdConfig } from '../shared/botd-config';

const TIMEOUT_MS = 8_000;
const DAY_S = 24 * 60 * 60;
const POOL_TTL_S = 35 * DAY_S; // a cycle's pool never changes
const PICK_TTL_S = 3 * DAY_S;
const DEGRADED_TTL_S = 60 * 60;
const BACKOFF_S = 5 * 60; // after a failed pool build, leave iNaturalist alone
const RATE_LIMIT_BACKOFF_S = 15 * 60;
export const DEFAULT_BOTD_VERSION = 'botd1';

/** Cache namespace: the version, then the config's fingerprint, so a changed config never reuses old data. */
export interface BotdRun {
	cfg: BotdConfig;
	version: string;
	/** Sent upstream. Not part of the cache namespace. */
	userAgent: string;
}

const scope = ({ cfg, version }: BotdRun) => `${version}-${botdFingerprint(cfg)}`;

export interface BirdPick {
	day: string;
	cell: Cell;
	/** iNaturalist taxon id. Absent in picks cached before it was added (they live 3 days). */
	taxonId?: number;
	scientificName: string;
	commonName: string;
	photoUrl: string;
	photoAttribution: string | null;
	photoLicense: string | null;
	observationCount: number;
	fact: { text: string; source: 'wikipedia'; url?: string } | null;
}

export interface Stats {
	fetches: number;
	cacheOps: number;
	/** An optional upstream failed: cache the answer only briefly. */
	degraded: boolean;
	cached: boolean;
	radiusKm?: number;
	species?: number;
}

async function fetchJson<T>(url: string, ua: string, stats: Stats): Promise<T> {
	stats.fetches += 1;
	const res = await fetch(url, {
		headers: { 'User-Agent': ua, Accept: 'application/json' },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) throw Object.assign(new Error(`${res.status} ${url}`), { status: res.status });
	return (await res.json()) as T;
}

// Null on failure; anything but "not found" marks the answer as degraded.
async function tryJson<T>(url: string, ua: string, stats: Stats): Promise<T | null> {
	try {
		return await fetchJson<T>(url, ua, stats);
	} catch (err) {
		if ((err as { status?: number }).status !== 404) {
			stats.degraded = true;
			console.warn('[birdie-proxy] botd upstream', err instanceof Error ? err.message : err);
		}
		return null;
	}
}

async function readCache<T>(key: Request, stats: Stats): Promise<T | null> {
	stats.cacheOps += 1;
	return cacheGet<T>(key);
}

async function writeCache(key: Request, value: unknown, ttl: number, stats: Stats): Promise<void> {
	stats.cacheOps += 1;
	await cacheSet(key, value, ttl);
}

// --- candidate pool ------------------------------------------------------------------

// Parsing the label list costs a few milliseconds: once per isolate, and only on a cache miss.
let recogniser: ((bird: PoolBird) => boolean) | null = null;

// Every request here is required: a partial pool would give a different bird in another data
// centre, so a failure fails the request (the app then picks on its own and retries).
async function loadPool(cell: Cell, date: string, run: BotdRun, stats: Stats): Promise<Pool> {
	const { cfg } = run;
	const cycle = cycleOf(date, cfg);
	const place = `${cell.lat},${cell.lng}`;
	const key = cacheKey(scope(run), 'pool', place, String(cycle.index));
	const cached = await readCache<Pool>(key, stats);
	if (cached) return cached;
	const backoff = cacheKey(scope(run), 'backoff', place);
	if (await readCache<boolean>(backoff, stats)) throw new Error('backing off after an iNaturalist failure');

	try {
		let radius = cfg.radiiKm[0];
		let all: SpeciesCounts = { results: [] };
		for (const km of cfg.radiiKm) {
			radius = km;
			all = await fetchJson<SpeciesCounts>(countsUrl(cell, cycle, km, cfg), run.userAgent, stats);
			if (wideEnough(all, cfg)) break;
		}
		// One at a time: iNaturalist asks for gentle use.
		const introduced = await fetchJson<SpeciesCounts>(countsUrl(cell, cycle, radius, cfg, true), run.userAgent, stats);
		const sounds = await fetchJson<SpeciesCounts>(soundsUrl(cell, cycle, cfg), run.userAgent, stats);
		const pool = buildPool(radius, all, introduced, sounds, cfg);
		await writeCache(key, pool, POOL_TTL_S, stats);
		return pool;
	} catch (err) {
		const limited = (err as { status?: number }).status === 429;
		await writeCache(backoff, true, limited ? RATE_LIMIT_BACKOFF_S : BACKOFF_S, stats);
		throw err;
	}
}

// --- chosen bird ---------------------------------------------------------------------

interface WikiSummary {
	type?: string;
	extract?: string;
	wikibase_item?: string;
	content_urls?: { mobile?: { page?: string }; desktop?: { page?: string } };
}

async function summary(lang: string, title: string, ua: string, stats: Stats): Promise<WikiSummary | null> {
	const data = await tryJson<WikiSummary>(
		`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
		ua,
		stats,
	);
	return data?.type === 'standard' && data.extract?.trim() ? data : null;
}

async function fetchFact(name: string, lang: string, ua: string, stats: Stats): Promise<BirdPick['fact']> {
	let page = await summary(lang, name, ua, stats);
	if (!page && lang !== 'en') {
		const english = await summary('en', name, ua, stats);
		const qid = english?.wikibase_item;
		if (qid) {
			const data = await tryJson<{
				entities?: Record<string, { sitelinks?: Record<string, { title?: string }> }>;
			}>(
				`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}` +
					`&props=sitelinks&sitefilter=${lang}wiki&format=json`,
				ua,
				stats,
			);
			const title = data?.entities?.[qid]?.sitelinks?.[`${lang}wiki`]?.title;
			if (title) page = await summary(lang, title, ua, stats);
		}
		page ??= english;
	}
	const text = page?.extract ? trimFact(page.extract) : '';
	if (!text) return null;
	return { text, source: 'wikipedia', url: page?.content_urls?.mobile?.page ?? page?.content_urls?.desktop?.page };
}

/** Null when the area has no bird to offer. Throws when iNaturalist cannot be reached. */
export async function pickBirdOfTheDay(
	cell: Cell,
	date: string,
	lang: string,
	run: BotdRun,
	stats: Stats,
): Promise<BirdPick | null> {
	const { cfg } = run;
	const key = cacheKey(scope(run), 'pick', `${cell.lat},${cell.lng}`, date, lang);
	const cached = await readCache<BirdPick>(key, stats);
	if (cached) {
		stats.cached = true;
		return cached;
	}

	const pool = await loadPool(cell, date, run, stats);
	stats.radiusKm = pool.radius;
	stats.species = pool.birds.length;
	if (pool.birds.length === 0) return null;

	recogniser ??= classifierFilter(BIRDNET_LABELS);
	const order = orderForDay(cell, date, pool, recogniser, cfg);
	const chosen = await describeFirst(order, lang, (id) =>
		tryJson<TaxonResponse>(`${INAT_BASE}/taxa/${id}?locale=${lang}`, run.userAgent, stats),
		cfg,
	);
	if (!chosen) return null;
	const { bird, photo, common } = chosen;
	const pick: BirdPick = {
		day: date,
		cell,
		taxonId: bird.id,
		scientificName: bird.name,
		commonName: common,
		photoUrl: photo.url,
		photoAttribution: photo.attribution,
		photoLicense: photo.license,
		observationCount: bird.count,
		fact: await fetchFact(bird.name, lang, run.userAgent, stats),
	};
	await writeCache(key, pick, stats.degraded ? DEGRADED_TTL_S : PICK_TTL_S, stats);
	return pick;
}
