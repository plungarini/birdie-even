import { Sunrise } from 'lucide-react';
import type { BirdingLevel } from '../../../server/shared/birding';
import { getCachedWeather, subscribeWeather } from '../weather/forecast-cache';
import { getJournalIndex, subscribeJournal } from '../../journal';
import { DAWN_BONUS, dawnWindowLabels, localDayKey } from '../../points';
import { getBirdiePreferences, subscribePreferences } from '../../preferences';
import { defineBanner } from '../types';

// The card's own window is fixed, in the phone's local time; the bonus follows the real sunrise.
const START_MIN = 4 * 60 + 30;
const END_MIN = 9 * 60 + 30;
const END_LABEL = '09:30';

interface Dawn {
	level: BirdingLevel | null;
	reason: string | null;
	/** What the dawn bonus asks for today; null without a saved place or a sunrise. */
	bonus: string | null;
}

function minutesOfDay(d: Date): number {
	return d.getHours() * 60 + d.getMinutes();
}

function inWindow(now: Date): boolean {
	const m = minutesOfDay(now);
	return m >= START_MIN && m < END_MIN;
}

// Milliseconds until the window next opens or closes.
function msToBoundary(now: Date): number {
	const m = minutesOfDay(now);
	const target = m < START_MIN ? START_MIN : m < END_MIN ? END_MIN : START_MIN + 24 * 60;
	const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, target, 0, 0);
	return Math.max(1_000, at.getTime() - now.getTime());
}

function bonusLine(now: Date): string | null {
	if (getJournalIndex().stats?.dawnHeardDays.includes(localDayKey(now.getTime()))) {
		return `Dawn chorus bonus earned today: +${DAWN_BONUS} points.`;
	}
	const window = dawnWindowLabels(now.getTime(), getBirdiePreferences());
	return window && `Hear a bird between ${window.from} and ${window.to} for +${DAWN_BONUS} points.`;
}

// `peek` must keep returning the same reference while nothing changed.
let current: Dawn | null = null;

function peek(): Dawn | null {
	if (!inWindow(new Date())) {
		current = null;
		return null;
	}
	const weather = getCachedWeather();
	const level = weather?.birding.level ?? null;
	if (level === 'poor') {
		current = null;
		return null;
	}
	const reason = weather?.birding.reason ?? null;
	const bonus = bonusLine(new Date());
	if (!current || current.level !== level || current.reason !== reason || current.bonus !== bonus) {
		current = { level, reason, bonus };
	}
	return current;
}

// Wakes the carousel when the clock crosses the window, and when the weather, journal, place or app state changes.
function subscribe(listener: () => void): () => void {
	let timer = 0;
	const arm = () => {
		window.clearTimeout(timer);
		timer = window.setTimeout(() => {
			listener();
			arm();
		}, msToBoundary(new Date()));
	};
	const onVisible = () => {
		if (document.visibilityState !== 'visible') return;
		listener();
		arm();
	};
	arm();
	document.addEventListener('visibilitychange', onVisible);
	const unsubscribes = [subscribeWeather(listener), subscribeJournal(listener), subscribePreferences(listener)];
	return () => {
		window.clearTimeout(timer);
		document.removeEventListener('visibilitychange', onVisible);
		for (const unsubscribe of unsubscribes) unsubscribe();
	};
}

// No action: the listening button is on this very screen, so there is nowhere to send the tap.
export const dawnChorusBanner = defineBanner<Dawn>({
	id: 'dawn-chorus',
	priority: true,
	// The window is judged in `peek`, which is re-read whenever `subscribe` fires.
	precondition: () => true,
	data: { subscribe, peek },
	Component: ({ data }) => (
		<div className='banner-flow banner-flow--dawn'>
			<div className='banner-head'>
				<p className='banner-kicker min-w-0 truncate'>Dawn chorus</p>
				<span className='banner-glass banner-chip'>
					<Sunrise size={14} aria-hidden='true' />
					Until {END_LABEL}
				</span>
			</div>
			<p className='banner-title'>Prime listening time</p>
			<p className='banner-body line-clamp-3'>
				Birds are at their most vocal around sunrise.{' '}
				{data.bonus ?? 'A good moment to start listening.'}
			</p>
			{data.reason ?
				<div className='banner-foot'>
					<p className='banner-meta line-clamp-1'>{data.reason}</p>
				</div>
			:	null}
		</div>
	),
});
