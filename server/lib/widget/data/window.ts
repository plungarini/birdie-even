// What the dawn forecast means for listening. Pure, with the app's own verdict rules.
import { birdingVerdict, type BirdingLevel, type BirdingReason } from '../../../shared/birding';
import { DAWN_AFTER_MS, DAWN_BEFORE_MS } from '../../../shared/dawn-window';
import type { HourForecast } from './dawn';

const HOUR_MS = 3_600_000;
const RAIN_HOURS = 6;
const RANK: Record<BirdingLevel, number> = { good: 0, fair: 1, poor: 2 };

export interface ListeningWindow {
	start: number;
	end: number;
	level: BirdingLevel;
	reason: BirdingReason;
}

interface Span {
	start: number;
	end: number;
	verdict: ReturnType<typeof birdingVerdict>;
}

const worst = (spans: Span[]) =>
	spans.reduce((a, b) => (RANK[b.verdict.level] > RANK[a.verdict.level] ? b : a)).verdict;

const length = (spans: Span[]) => (spans.length ? spans[spans.length - 1].end - spans[0].start : 0);

// The longest stretch of hours that are not poor.
function bestRun(spans: Span[]): Span[] {
	let best: Span[] = [];
	let run: Span[] = [];
	for (const span of spans) {
		run = span.verdict.level === 'poor' ? [] : [...run, span];
		if (length(run) > length(best)) best = run;
	}
	return best;
}

/**
 * Around `sunrise` (-45 to +75 min). 'best' narrows it to its longest stretch that is not poor, 'sunrise'
 * keeps it whole; the verdict is the worst of the hours kept. Null when the forecast does not reach it.
 */
export function listeningWindow(
	hours: readonly HourForecast[],
	sunrise: number,
	mode: 'best' | 'sunrise',
): ListeningWindow | null {
	const from = sunrise - DAWN_BEFORE_MS;
	const to = sunrise + DAWN_AFTER_MS;
	const spans: Span[] = hours
		.filter((h) => h.at + HOUR_MS > from && h.at < to)
		.map((h) => ({ start: Math.max(from, h.at), end: Math.min(to, h.at + HOUR_MS), verdict: birdingVerdict(h) }));
	if (!spans.length) return null;
	const run = mode === 'best' ? bestRun(spans) : [];
	const kept = run.length ? run : spans;
	return { start: kept[0].start, end: kept[kept.length - 1].end, ...worst(kept) };
}

export interface Outlook {
	/** Of the hour in progress. */
	windKmh: number;
	tempC: number;
	/** Chance of rain of this hour and the 5 after it. */
	rainBars: (number | null)[];
	/** Their highest, null when unknown. */
	rainChance: number | null;
}

export function outlookAt(hours: readonly HourForecast[], now: number): Outlook | null {
	const index = hours.findIndex((h) => now >= h.at && now < h.at + HOUR_MS);
	if (index < 0) return null;
	const rainBars = hours.slice(index, index + RAIN_HOURS).map((h) => h.rainChance);
	const known = rainBars.filter((v): v is number => v !== null);
	return {
		windKmh: hours[index].windKmh,
		tempC: hours[index].tempC,
		rainBars,
		rainChance: known.length ? Math.max(...known) : null,
	};
}
