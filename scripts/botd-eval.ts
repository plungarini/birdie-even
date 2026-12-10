// Offline evaluation of the bird-of-the-day picker (no UI). Replays the app's local pipeline
// (src/banners/bird-of-the-day/ / server/lib/bird-of-the-day.ts) with the shared selection
// code in server/shared/botd.ts, for a list of places and a window of days, and reports quality.
//
//   npx tsx scripts/botd-eval.ts [--places milan,tokyo|all] [--days 62] [--start 2026-12-10]
//                                [--no-fact] [--delay 1000] [--set key=value,key=value]
//   --set overrides the pipeline config for a what-if run (keys of BotdConfig; lists separated by |):
//   npm run botd:eval -- --places milan --set minCount=1,minVocal=0.3,radiiKm=50\|150\|500
//   npm run botd:eval -- --places milan --days 35 --no-fact
//
// Network is polite: User-Agent 'birdie-botd-eval', >= 1 s between live requests, 429 backoff,
// and every raw API response is cached in scripts/.cache/ so reruns are free.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIRDNET_LABELS } from '../server/shared/birdnet-labels';
import {
	buildPool,
	classifierFilter,
	countsUrl,
	cycleOf,
	describeFirst,
	INAT_BASE,
	orderForDay,
	snapToCell,
	soundsUrl,
	wideEnough,
	type Cycle,
	type Pool,
	type PoolBird,
	type SpeciesCounts,
	type TaxonResponse,
} from '../server/shared/botd';
import { DEFAULT_BOTD_CONFIG, resolveBotdConfig, type BotdConfig } from '../server/shared/botd-config';
import { trimFact } from '../server/shared/trim-fact';
import { legacyHalf, legacyOrderForDay } from './botd-legacy';

// --- places ---------------------------------------------------------------------------------
const PLACES: Record<string, { name: string; lat: number; lng: number }> = {
	milan: { name: 'Milan IT', lat: 45.4642, lng: 9.19 },
	london: { name: 'London UK', lat: 51.5074, lng: -0.1278 },
	newyork: { name: 'New York US', lat: 40.7128, lng: -74.006 },
	saopaulo: { name: 'Sao Paulo BR', lat: -23.5505, lng: -46.6333 },
	nairobi: { name: 'Nairobi KE', lat: -1.2921, lng: 36.8219 },
	capetown: { name: 'Cape Town ZA', lat: -33.9249, lng: 18.4241 },
	mumbai: { name: 'Mumbai IN', lat: 19.076, lng: 72.8777 },
	tokyo: { name: 'Tokyo JP', lat: 35.6762, lng: 139.6503 },
	sydney: { name: 'Sydney AU', lat: -33.8688, lng: 151.2093 },
	ulaanbaatar: { name: 'Ulaanbaatar MN', lat: 47.8864, lng: 106.9057 },
	honolulu: { name: 'Honolulu US', lat: 21.3069, lng: -157.8583 },
	alicesprings: { name: 'Alice Springs AU', lat: -23.698, lng: 133.8807 },
	reykjavik: { name: 'Reykjavik IS', lat: 64.1466, lng: -21.9426 },
	anchorage: { name: 'Anchorage US', lat: 61.2181, lng: -149.9003 },
	singapore: { name: 'Singapore SG', lat: 1.3521, lng: 103.8198 },
};

// --- CLI ------------------------------------------------------------------------------------
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string, fallback: string) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const DAYS = Number(opt('days', '62'));
const START = opt('start', new Date().toISOString().slice(0, 10));
const WITH_FACT = !flag('no-fact');
const DELAY_MS = Number(opt('delay', '1000'));
const placeArg = opt('places', 'all').toLowerCase();
const placeKeys =
	placeArg === 'all'
		? Object.keys(PLACES)
		: placeArg.split(',').map((s) => s.trim().replace(/[^a-z]/g, ''));
for (const k of placeKeys) if (!PLACES[k]) throw new Error(`unknown place '${k}'; known: ${Object.keys(PLACES).join(', ')}`);
if (!Number.isInteger(DAYS) || DAYS < 1) throw new Error('--days must be a positive integer');
if (!/^\d{4}-\d{2}-\d{2}$/.test(START) || Number.isNaN(Date.parse(START))) throw new Error('--start must be YYYY-MM-DD');

// --- config (what-if overrides) --------------------------------------------------------------
const LIST_SEPARATOR = '|'; // commas separate the key=value pairs, so lists use this
function parseOverrides(text: string): Partial<BotdConfig> {
	const out: Record<string, number | number[] | string[]> = {};
	for (const pair of text.split(',').filter(Boolean)) {
		const at = pair.indexOf('=');
		const key = pair.slice(0, at);
		const raw = pair.slice(at + 1);
		if (at < 1 || !(key in DEFAULT_BOTD_CONFIG)) throw new Error(`--set: unknown key in '${pair}'; known: ${Object.keys(DEFAULT_BOTD_CONFIG).join(', ')}`);
		const defaultValue = DEFAULT_BOTD_CONFIG[key as keyof BotdConfig];
		const items = raw.split(LIST_SEPARATOR);
		if (key === 'freeLicenses') out[key] = items;
		else out[key] = Array.isArray(defaultValue) ? items.map(Number) : Number(raw);
	}
	return out as Partial<BotdConfig>;
}
const requested = parseOverrides(opt('set', ''));
const cfg = resolveBotdConfig(requested);
for (const [key, value] of Object.entries(requested)) {
	if (JSON.stringify(cfg[key as keyof BotdConfig]) !== JSON.stringify(value)) throw new Error(`--set: invalid value for ${key}: ${JSON.stringify(value)}`);
}
/** The effective settings that differ from the defaults. */
const overrides = (Object.keys(cfg) as Array<keyof BotdConfig>)
	.filter((k) => JSON.stringify(cfg[k]) !== JSON.stringify(DEFAULT_BOTD_CONFIG[k]))
	.map((k) => `${k}=${Array.isArray(cfg[k]) ? (cfg[k] as unknown[]).join(LIST_SEPARATOR) : cfg[k]}`);
const overridesText = overrides.length ? overrides.join(', ') : 'none (defaults)';

// --- thresholds (a place gets WARN when one is violated) ------------------------------------
const MIN_LISTENABLE_POOL = cfg.cycleDays; // classifier-known listenable birds in the pool (a cycle needs this many)
const MIN_REPEAT_GAP_DAYS = cfg.cycleDays + 1; // first repeat of a species anywhere in the window (balanced cells)
const MIN_SPARSE_REPEAT_GAP_DAYS = 20; // same, when a half is too small and neighbouring cycles share birds
const PASSERINE_VOCAL_FROM = 0.9; // a pick with this vocal score or more counts as a passerine
const LOW_VOCAL_BELOW = 0.5; // a pick below this vocal score counts as low-vocal
const MIN_PASSERINE_SHARE = 0.6; // picks with vocal >= PASSERINE_VOCAL_FROM
const PASSERINE_KEY = `passerine share (vocal>=${PASSERINE_VOCAL_FROM})`;
const LOW_VOCAL_KEY = `low vocal share (<${LOW_VOCAL_BELOW})`;
const MAX_LOW_VOCAL_SHARE = 0.1; // picks with vocal < LOW_VOCAL_BELOW
const MIN_CLASSIFIER_SHARE = 1.0; // picks on the BirdNET list
const MAX_AVG_COUNT_PERCENTILE = 0.55; // 0 = most recorded known bird, 1 = least; lower = easier to find
const MIN_PHOTO_COVERAGE = 1.0; // days with a free photo
const MAX_FALLBACK_SHARE = 0.15; // days where the first candidate had no free photo
const MIN_FACT_COVERAGE = 0.9; // only checked with facts on
const MAX_NO_PICK_DAYS = 0;
const MAX_DUPLICATES_IN_CYCLE = 0;

// --- polite cached HTTP ---------------------------------------------------------------------
const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = join(HERE, '.cache', 'http');
mkdirSync(CACHE_DIR, { recursive: true });
const UA = 'birdie-botd-eval';
let lastRequestAt = 0;
let liveRequests = 0;
let cacheHits = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(url: string): Promise<T | null> {
	const file = join(CACHE_DIR, createHash('sha1').update(url).digest('hex') + '.json');
	if (existsSync(file)) {
		cacheHits += 1;
		return JSON.parse(readFileSync(file, 'utf8')) as T;
	}
	for (let attempt = 0; attempt < 6; attempt += 1) {
		const wait = lastRequestAt + DELAY_MS - Date.now();
		if (wait > 0) await sleep(wait);
		lastRequestAt = Date.now();
		liveRequests += 1;
		try {
			const res = await fetch(url, {
				headers: { 'User-Agent': UA, Accept: 'application/json' },
				signal: AbortSignal.timeout(25_000),
			});
			if (res.status === 404) return null;
			if (res.status === 429 || res.status >= 500) {
				const retryAfter = Number(res.headers.get('retry-after'));
				const backoff = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5_000 * 2 ** attempt;
				console.warn(`  ! HTTP ${res.status}, waiting ${Math.round(backoff / 1000)}s (attempt ${attempt + 1})`);
				await sleep(backoff);
				continue;
			}
			if (!res.ok) return null;
			const text = await res.text();
			writeFileSync(file, text);
			return JSON.parse(text) as T;
		} catch (err) {
			console.warn(`  ! ${(err as Error).message}, retrying`);
			await sleep(3_000);
		}
	}
	return null;
}

// --- pipeline replica (src/banners/bird-of-the-day/ pool.ts, fact.ts) -------------------
async function fetchPool(lat: number, lng: number, cycle: Cycle): Promise<Pool | null> {
	const cell = snapToCell(lat, lng, cfg);
	let radius = cfg.radiiKm[0];
	let all: SpeciesCounts | null = null;
	for (const km of cfg.radiiKm) {
		radius = km;
		all = await getJson<SpeciesCounts>(countsUrl(cell, cycle, km, cfg));
		if (!all?.results || wideEnough(all, cfg)) break;
	}
	if (!all?.results) return null;
	const introduced = await getJson<SpeciesCounts>(countsUrl(cell, cycle, radius, cfg, true));
	if (!introduced?.results) return null;
	const sounds = await getJson<SpeciesCounts>(soundsUrl(cell, cycle, cfg));
	return sounds?.results ? buildPool(radius, all, introduced, sounds, cfg) : null;
}

interface WikiSummary {
	type?: string;
	extract?: string;
}
async function fetchFactText(scientificName: string): Promise<string | null> {
	const data = await getJson<WikiSummary>(
		`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(scientificName.replace(/ /g, '_'))}`,
	);
	if (!data || data.type !== 'standard' || !data.extract?.trim()) return null;
	return trimFact(data.extract) || null;
}

// --- evaluation -----------------------------------------------------------------------------
interface DayResult {
	date: string;
	cycle: number;
	bird: PoolBird | null;
	depth: number; // index of the chosen bird in the candidate order (0 = the day's own bird)
	firstChoice: string;
	license: string | null;
	percentile: number | null; // rank among known birds by count, 0 = most recorded
	fact: string | null | undefined; // undefined = not fetched
	deterministic: boolean;
	previous: PoolBird | null; // first candidate of the algorithm before the sparse-cell fix (no photo fallback)
}

interface PlaceReport {
	key: string;
	name: string;
	poolInfo: { cycle: number; radius: number | null; size: number; known: number; listenable: number; balanced: boolean }[];
	days: DayResult[];
	problems: string[];
	warns: string[];
	metrics: Record<string, number | string>;
	surprising: DayResult[];
	licenseMix: Record<string, number>;
}

const recognised = classifierFilter(BIRDNET_LABELS);
// Both halves of the cell can fill a cycle with listenable birds (see orderForDay).
function isBalanced(cell: { lat: number; lng: number }, pool: Pool): boolean {
	const listenable = [0, 0];
	for (const b of pool.birds.filter(recognised)) if (b.vocal >= cfg.minVocal) listenable[legacyHalf(cell, b)] += 1;
	return listenable.every((n) => n >= cfg.cycleDays);
}
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

async function evaluate(key: string): Promise<PlaceReport> {
	const { name, lat, lng } = PLACES[key];
	const cell = snapToCell(lat, lng, cfg);
	console.log(`\n== ${name} (cell ${cell.lat},${cell.lng}) ==`);
	const pools = new Map<number, Pool | null>();
	const report: PlaceReport = { key, name, poolInfo: [], days: [], problems: [], warns: [], metrics: {}, surprising: [], licenseMix: {} };

	for (let i = 0; i < DAYS; i += 1) {
		const date = addDays(START, i);
		const cycle = cycleOf(date, cfg);
		if (!pools.has(cycle.index)) {
			const pool = await fetchPool(lat, lng, cycle);
			pools.set(cycle.index, pool);
			const known = pool?.birds.filter(recognised).length ?? 0;
			report.poolInfo.push({
				cycle: cycle.index,
				radius: pool?.radius ?? null,
				size: pool?.birds.length ?? 0,
				known,
				listenable: pool ? pool.birds.filter((b) => recognised(b) && b.vocal >= cfg.minVocal).length : 0,
					balanced: pool ? isBalanced(cell, pool) : false,
			});
			console.log(`  cycle ${cycle.index}: pool ${pool ? `${pool.birds.length} birds, ${pool.radius} km, ${known} known` : 'UNAVAILABLE'}`);
		}
		const pool = pools.get(cycle.index) ?? null;
		const base: DayResult = { date, cycle: cycle.index, bird: null, depth: -1, firstChoice: '-', license: null, percentile: null, fact: undefined, deterministic: true, previous: null };
		if (!pool || pool.birds.length === 0) {
			report.days.push(base);
			continue;
		}
		const taxa = (id: number) => getJson<TaxonResponse>(`${INAT_BASE}/taxa/${id}?locale=en`);
		const order = orderForDay(cell, date, pool, recognised, cfg);
		const chosen = await describeFirst(order, 'en', taxa, cfg);
		// Determinism: recompute from scratch, including a fresh pool built from the same raw responses.
		const order2 = orderForDay(cell, date, JSON.parse(JSON.stringify(pool)) as Pool, classifierFilter(BIRDNET_LABELS), cfg);
		const chosen2 = await describeFirst(order2, 'en', taxa, cfg);
		base.firstChoice = order[0]?.name ?? '-';
			base.previous = legacyOrderForDay(cell, date, pool, recognised)[0] ?? null;
		base.deterministic = chosen?.bird.name === chosen2?.bird.name && order.slice(0, 6).map((b) => b.name).join() === order2.slice(0, 6).map((b) => b.name).join();
		if (chosen) {
			base.bird = chosen.bird;
			base.depth = order.indexOf(chosen.bird);
			base.license = chosen.photo.license;
			const known = pool.birds.filter(recognised);
			const rank = known.findIndex((b) => b.id === chosen.bird.id);
			base.percentile = rank >= 0 && known.length > 1 ? rank / (known.length - 1) : null;
			if (WITH_FACT) base.fact = await fetchFactText(chosen.bird.name);
		}
		report.days.push(base);
	}

	// --- metrics
	const d = report.days;
	const picked = d.filter((x) => x.bird);
	const n = d.length;
	const m = report.metrics;
	const unavailable = report.poolInfo.filter((p) => p.radius === null).length;
	if (unavailable) report.problems.push(`${unavailable} cycle pool(s) could not be fetched`);
	const noPick = d.filter((x) => !x.bird);
	m['days'] = n;
	m['no-pick days'] = noPick.length;
	if (noPick.length > MAX_NO_PICK_DAYS) report.warns.push(`${noPick.length} day(s) without a pick (${noPick.slice(0, 3).map((x) => x.date).join(', ')}...)`);

	const widened = report.poolInfo.filter((p) => p.radius !== null && p.radius > cfg.radiiKm[0]).length;
	m['pool radius km'] = report.poolInfo.map((p) => p.radius ?? '?').join('/');
	m['pool size'] = report.poolInfo.map((p) => p.size).join('/');
	m['listenable known'] = report.poolInfo.map((p) => p.listenable).join('/');
	m['widened cycles'] = widened;
	for (const p of report.poolInfo) {
		if (p.radius !== null && p.listenable < MIN_LISTENABLE_POOL) report.warns.push(`cycle ${p.cycle}: only ${p.listenable} listenable known birds (<${MIN_LISTENABLE_POOL}), radius ${p.radius} km`);
	}

	// Distinct inside a cycle.
	let dups = 0;
	const byCycle = new Map<number, string[]>();
	for (const x of picked) byCycle.set(x.cycle, [...(byCycle.get(x.cycle) ?? []), x.bird!.name]);
	const cycleDistinct: string[] = [];
	for (const [c, names] of byCycle) {
		const distinct = new Set(names).size;
		dups += names.length - distinct;
		cycleDistinct.push(`c${c}:${distinct}/${names.length}`);
	}
	m['distinct per cycle'] = cycleDistinct.join(' ');
	m['duplicates inside a cycle'] = dups;
	if (dups > MAX_DUPLICATES_IN_CYCLE) report.warns.push(`${dups} repeated bird(s) inside one cycle`);

	// First repeat gap across the whole window.
	const lastSeen = new Map<string, number>();
	let minGap = Infinity;
	let gapWhat = '';
	d.forEach((x, i) => {
		if (!x.bird) return;
		const prev = lastSeen.get(x.bird.name);
		if (prev !== undefined && i - prev < minGap) {
			minGap = i - prev;
			gapWhat = `${x.bird.name} ${d[prev].date} -> ${x.date}`;
		}
		lastSeen.set(x.bird.name, i);
	});
	m['first repeat gap (days)'] = minGap === Infinity ? `none in ${n} days` : `${minGap} (${gapWhat})`;
	const allBalanced = report.poolInfo.every((p) => p.balanced);
	const wantedGap = allBalanced ? MIN_REPEAT_GAP_DAYS : MIN_SPARSE_REPEAT_GAP_DAYS;
	if (minGap < wantedGap) report.warns.push(`repeat after ${minGap} days (wanted >= ${wantedGap}, ${allBalanced ? 'balanced' : 'sparse'} cell): ${gapWhat}`);
	if (n <= cfg.cycleDays) report.problems.push(`window of ${n} days cannot test the cycle boundary (need > ${cfg.cycleDays})`);

	const p = picked.length || 1;
	const passerine = picked.filter((x) => x.bird!.vocal >= PASSERINE_VOCAL_FROM).length / p;
	const lowVocal = picked.filter((x) => x.bird!.vocal < LOW_VOCAL_BELOW).length / p;
	const onList = picked.filter((x) => recognised(x.bird!)).length / p;
	m[PASSERINE_KEY] = pct(passerine);
	m[LOW_VOCAL_KEY] = pct(lowVocal);
	m[`quiet picks (vocal<${cfg.minVocal})`] = `${picked.filter((x) => x.bird!.vocal < cfg.minVocal).length}/${picked.length}`;
	m['on classifier list'] = pct(onList);
	if (passerine < MIN_PASSERINE_SHARE) report.warns.push(`passerine share ${pct(passerine)} < ${pct(MIN_PASSERINE_SHARE)}`);
	if (lowVocal > MAX_LOW_VOCAL_SHARE) report.warns.push(`low-vocal share ${pct(lowVocal)} > ${pct(MAX_LOW_VOCAL_SHARE)}`);
	if (onList < MIN_CLASSIFIER_SHARE) report.warns.push(`only ${pct(onList)} of picks on the classifier list`);

	const percs = picked.map((x) => x.percentile).filter((v): v is number => v !== null);
	const avgPerc = percs.length ? percs.reduce((a, b) => a + b, 0) / percs.length : NaN;
	m['avg count percentile (0=common)'] = Number.isNaN(avgPerc) ? 'n/a' : avgPerc.toFixed(2);
	m['median observation count'] = [...picked].map((x) => x.bird!.count).sort((a, b) => a - b)[Math.floor(picked.length / 2)] ?? 0;
	if (avgPerc > MAX_AVG_COUNT_PERCENTILE) report.warns.push(`avg count percentile ${avgPerc.toFixed(2)} > ${MAX_AVG_COUNT_PERCENTILE} (picks hard to find)`);

	const photoCoverage = picked.filter((x) => x.license).length / n;
	m['photo coverage'] = pct(photoCoverage);
	for (const x of picked) report.licenseMix[x.license ?? 'none'] = (report.licenseMix[x.license ?? 'none'] ?? 0) + 1;
	m['licence mix'] = Object.entries(report.licenseMix).map(([k, v]) => `${k}:${v}`).join(' ');
	if (photoCoverage < MIN_PHOTO_COVERAGE) report.warns.push(`photo coverage ${pct(photoCoverage)}`);
	const fb = picked.filter((x) => x.depth > 0);
	const maxDepth = Math.max(0, ...picked.map((x) => x.depth));
	m['fallback (stand-in) days'] = `${fb.length} (${pct(fb.length / n)}), max depth ${maxDepth}`;
	if (fb.length) m['stand-in picks'] = fb.map((x) => `${x.date} ${x.bird!.name} (first choice ${x.firstChoice}, depth ${x.depth})`).join('; ');
	if (fb.length / n > MAX_FALLBACK_SHARE) report.warns.push(`stand-in used on ${pct(fb.length / n)} of days`);

	if (WITH_FACT) {
		const facts = picked.filter((x) => x.fact);
		const lens = facts.map((x) => x.fact!.length);
		m['fact coverage'] = pct(facts.length / n);
		m['fact length avg/max'] = lens.length ? `${Math.round(lens.reduce((a, b) => a + b, 0) / lens.length)}/${Math.max(...lens)}` : 'n/a';
		if (facts.length / n < MIN_FACT_COVERAGE) report.warns.push(`fact coverage ${pct(facts.length / n)} < ${pct(MIN_FACT_COVERAGE)}`);
	}

	const nondeterministic = d.filter((x) => !x.deterministic);
	m['non-deterministic days'] = nondeterministic.length;

	// Against the algorithm before the sparse-cell fix (first candidate only, so without photo fallback).
	const prev = d.filter((x) => x.previous);
	const prevByCycle = new Map<number, string[]>();
	for (const x of prev) prevByCycle.set(x.cycle, [...(prevByCycle.get(x.cycle) ?? []), x.previous!.name]);
	let prevDups = 0;
	for (const names of prevByCycle.values()) prevDups += names.length - new Set(names).size;
	const prevLast = new Map<string, number>();
	let prevGap = Infinity;
	d.forEach((x, i) => {
		if (!x.previous) return;
		const at = prevLast.get(x.previous.name);
		if (at !== undefined) prevGap = Math.min(prevGap, i - at);
		prevLast.set(x.previous.name, i);
	});
	const prevLow = prev.filter((x) => x.previous!.vocal < LOW_VOCAL_BELOW).length / Math.max(1, prev.length);
	m['previous algorithm'] =
		`picks differ on ${prev.filter((x) => x.previous!.name !== x.firstChoice).length}/${n} days; ` +
		`dups in cycle ${prevDups}, first repeat gap ${prevGap === Infinity ? 'none' : prevGap}, low vocal ${pct(prevLow)}`;
	m['balanced cycles'] = `${report.poolInfo.filter((p) => p.balanced).length}/${report.poolInfo.length}`;
	if (nondeterministic.length) report.warns.push(`${nondeterministic.length} day(s) not deterministic`);

	report.surprising = [...picked]
		.sort((a, b) => a.bird!.vocal - b.bird!.vocal || a.bird!.count - b.bird!.count)
		.slice(0, 10);
	return report;
}

// --- output ---------------------------------------------------------------------------------
function row(cells: string[], widths: number[]) {
	return cells.map((c, i) => c.padEnd(widths[i])).join('  ');
}

function summaryTable(reports: PlaceReport[]): string {
	const head = ['place', 'radius', 'pool', 'listen', 'distinct', 'gap', 'pass%', 'low%', 'pctl', 'photo', 'standin', 'result'];
	const rows = reports.map((r) => [
		r.name,
		String(r.metrics['pool radius km']),
		String(r.metrics['pool size']),
		String(r.metrics['listenable known']),
		String(r.metrics['duplicates inside a cycle'] === 0 ? 'ok' : 'DUP'),
		String(r.metrics['first repeat gap (days)']).split(' ')[0],
		String(r.metrics[PASSERINE_KEY]),
		String(r.metrics[LOW_VOCAL_KEY]),
		String(r.metrics['avg count percentile (0=common)']),
		String(r.metrics['photo coverage']),
		String(r.metrics['fallback (stand-in) days']).split(' ')[0],
		r.warns.length ? 'WARN' : 'PASS',
	]);
	const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
	return [row(head, widths), row(head.map((h) => '-'.repeat(h.length)), widths), ...rows.map((r) => row(r, widths))].join('\n');
}

function markdown(reports: PlaceReport[]): string {
	const out: string[] = [];
	out.push('# Bird of the day evaluation', '');
	out.push(`Start ${START}, ${DAYS} days, facts ${WITH_FACT ? 'on' : 'off'}, generated ${new Date().toISOString()}`, '');
	out.push(`Config overrides: ${overridesText}`, '');
	out.push('## Thresholds', '');
	out.push(
		`- listenable known birds per pool >= ${MIN_LISTENABLE_POOL}`,
		`- first repeat gap >= ${MIN_REPEAT_GAP_DAYS} days; duplicates inside a cycle <= ${MAX_DUPLICATES_IN_CYCLE}`,
		`- passerine share >= ${pct(MIN_PASSERINE_SHARE)}; low-vocal share <= ${pct(MAX_LOW_VOCAL_SHARE)}`,
		`- on classifier list >= ${pct(MIN_CLASSIFIER_SHARE)}; avg count percentile <= ${MAX_AVG_COUNT_PERCENTILE}`,
		`- photo coverage >= ${pct(MIN_PHOTO_COVERAGE)}; stand-in share <= ${pct(MAX_FALLBACK_SHARE)}`,
		`- fact coverage >= ${pct(MIN_FACT_COVERAGE)} (facts on only); no-pick days <= ${MAX_NO_PICK_DAYS}; deterministic`,
		'',
	);
	out.push('## Summary', '', '```', summaryTable(reports), '```', '');
	for (const r of reports) {
		out.push(`## ${r.name}: ${r.warns.length ? 'WARN' : 'PASS'}`, '');
		for (const [k, v] of Object.entries(r.metrics)) out.push(`- ${k}: ${v}`);
		if (r.warns.length) out.push('', '**Warnings**', ...r.warns.map((w) => `- ${w}`));
		if (r.problems.length) out.push('', '**Problems**', ...r.problems.map((w) => `- ${w}`));
		out.push('', '**Most surprising picks** (lowest vocal, then lowest count)', '', '| date | bird | vocal | count | depth | licence |', '|---|---|---|---|---|---|');
		for (const x of r.surprising) out.push(`| ${x.date} | ${x.bird!.common} (${x.bird!.name}) | ${x.bird!.vocal} | ${x.bird!.count} | ${x.depth} | ${x.license} |`);
		out.push('');
	}
	return out.join('\n');
}

async function main() {
	console.log(`config overrides: ${overridesText}`);
	console.log(`botd-eval: ${placeKeys.length} place(s) x ${DAYS} days from ${START}, facts ${WITH_FACT ? 'on' : 'off'}, delay ${DELAY_MS} ms`);
	const reports: PlaceReport[] = [];
	for (const key of placeKeys) reports.push(await evaluate(key));

	console.log('\n' + summaryTable(reports));
	for (const r of reports) {
		console.log(`\n-- ${r.name}: ${r.warns.length ? 'WARN' : 'PASS'}`);
		for (const [k, v] of Object.entries(r.metrics)) console.log(`   ${k}: ${v}`);
		for (const w of r.warns) console.log(`   WARN ${w}`);
		for (const w of r.problems) console.log(`   PROBLEM ${w}`);
		console.log('   most surprising picks:');
		for (const x of r.surprising) console.log(`     ${x.date}  ${x.bird!.common} (${x.bird!.name}) vocal ${x.bird!.vocal} count ${x.bird!.count} depth ${x.depth}`);
	}
	const overall = reports.reduce(
		(acc, r) => {
			const picked = r.days.filter((x) => x.bird);
			acc.days += r.days.length;
			acc.picked += picked.length;
			acc.pass += picked.filter((x) => x.bird!.vocal >= PASSERINE_VOCAL_FROM).length;
			acc.low += picked.filter((x) => x.bird!.vocal < LOW_VOCAL_BELOW).length;
			acc.warn += r.warns.length ? 1 : 0;
			return acc;
		},
		{ days: 0, picked: 0, pass: 0, low: 0, warn: 0 },
	);
	console.log(
		`\nOVERALL: ${overall.picked}/${overall.days} days picked, passerine ${pct(overall.pass / Math.max(1, overall.picked))}, low-vocal ${pct(overall.low / Math.max(1, overall.picked))}, ` +
			`${overall.warn}/${reports.length} place(s) with WARN; live requests ${liveRequests}, cache hits ${cacheHits}`,
	);
	console.log(overall.warn ? 'RESULT: WARN' : 'RESULT: PASS');

	const file = join(HERE, '.cache', 'botd-eval-report.md');
	writeFileSync(file, markdown(reports));
	console.log(`report written to ${file}`);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
