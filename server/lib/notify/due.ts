// Which notification, if any, a recipient is due, and its text. Pure apart from the bird lookup the daily
// nudge makes (passed in), so that it is unit tested. One event is handed out per poll, the earliest due.
import { nextMilestone } from '../../shared/milestones';
import { sunTimes } from '../../shared/sun';
import { isoWeekKey } from '../../shared/weeks';
import { decodeLifeBlob, parseNotify, type LifeBlob, type NotifyPrefs } from '../../shared/widget';
import { localDate, localInstant, localTime } from '../../shared/zone';
import { currentLife } from '../widget/life-now';

/** What the phone mirrored, as strings, exactly as the widget request carried them. */
export interface RecipientState {
	nf: string;
	life: string;
	tz: string;
	/** `lat,lng` of the Bird-of-the-day cell, '' without a location. */
	cell: string;
	lang: string;
}

export interface Pending {
	id: string;
	start: number;
	end: number;
	kind: 'daily' | 'streak' | 'milestone';
	/** Milestone events: species left. */
	left?: number;
}

const HOUR_MS = 3_600_000;
const DAILY_WINDOW_MS = 3 * HOUR_MS;
const DAWN_LEAD_MS = 30 * 60_000;
const STREAK_HOUR = 19;
const STREAK_WINDOW_MS = 3 * HOUR_MS;
const MILESTONE_HOUR = 9;
/** Friday, Saturday and Sunday: a week streak only breaks at the end of the week. */
const STREAK_DAYS = new Set([5, 6, 0]);

const parseCell = (raw: string): { lat: number; lng: number } | null => {
	const [lat, lng] = raw.split(',').map(Number);
	return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};

function weekdayOf(date: string): number {
	return new Date(`${date}T12:00:00Z`).getUTCDay();
}

function dailyStart(prefs: NotifyPrefs, date: string, tz: string, cell: string): number {
	if (prefs.daily === 'time') return localInstant(date, prefs.hour, tz);
	const place = parseCell(cell);
	const sun = place ? sunTimes(date, tz, place.lat, place.lng) : null;
	return sun ? sun.sunrise - DAWN_LEAD_MS : localInstant(date, prefs.daily === 'dawn' ? 7 : prefs.hour, tz);
}

/** Every event that exists today, due or not, earliest first. */
export function pendingEvents(state: RecipientState, now: number): Pending[] {
	const prefs = parseNotify(state.nf);
	if (!prefs.on) return [];
	const date = localDate(now, state.tz);
	const blob = decodeLifeBlob(state.life);
	const events: Pending[] = [];

	if (prefs.daily !== 'off') {
		const start = dailyStart(prefs, date, state.tz, state.cell);
		events.push({ id: `daily-${date}`, start, end: start + DAILY_WINDOW_MS, kind: 'daily' });
	}
	if (blob) {
		const life = currentLife(blob, date);
		const thisWeek = isoWeekKey(Date.parse(`${date}T12:00:00Z`));
		if (prefs.streak && life.streak > 0 && blob.lastWeek !== thisWeek && STREAK_DAYS.has(weekdayOf(date))) {
			const start = localInstant(date, STREAK_HOUR, state.tz);
			events.push({ id: `streak-${date}`, start, end: start + STREAK_WINDOW_MS, kind: 'streak' });
		}
		const left = nextMilestone(life.count) - life.count;
		if (prefs.milestone && life.count > 0 && (left === 3 || left === 1)) {
			const start = localInstant(date, MILESTONE_HOUR, state.tz);
			events.push({
				id: `milestone-${life.count + left}-${left}`,
				start,
				end: start + 6 * HOUR_MS,
				kind: 'milestone',
				left,
			});
		}
	}
	return events.sort((a, b) => a.start - b.start);
}

/** The earliest event whose window is open and which the app has not acknowledged. */
export function dueEvent(state: RecipientState, acked: readonly string[], now: number): Pending | null {
	return pendingEvents(state, now).find((e) => e.start <= now && now < e.end && !acked.includes(e.id)) ?? null;
}

export interface Notification {
	available: true;
	id: string;
	title: string;
	description: string;
}

export interface DailyFacts {
	/** Today's bird; null when it could not be found. */
	bird: string | null;
}

/** Text of an event. `facts` is only read for the daily nudge. */
export function notificationFor(event: Pending, state: RecipientState, now: number, facts: DailyFacts): Notification {
	const base = { available: true as const, id: event.id };
	const blob: LifeBlob | null = decodeLifeBlob(state.life);
	if (event.kind === 'streak') {
		const streak = blob ? currentLife(blob, localDate(now, state.tz)).streak : 0;
		return {
			...base,
			title: 'Keep your streak',
			description: `No bird heard yet this week. Listen once to keep your ${streak}-week streak.`,
		};
	}
	if (event.kind === 'milestone') {
		const left = event.left ?? 1;
		const goal = blob ? nextMilestone(blob.count) : 0;
		return {
			...base,
			title: 'Almost there',
			description: `${left} more species to reach ${goal} on your life list.`,
		};
	}
	const place = parseCell(state.cell);
	const sun = place ? sunTimes(localDate(now, state.tz), state.tz, place.lat, place.lng) : null;
	const parts = [
		facts.bird ? `Bird of the day: ${facts.bird}.` : 'A good day to listen for birds.',
		sun ? `Sunrise at ${localTime(sun.sunrise, state.tz)}.` : '',
	].filter(Boolean);
	return { ...base, title: 'Time to listen', description: parts.join(' ') };
}
