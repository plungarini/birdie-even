// The notification choices: written by the phone (Settings), read by the Worker through the widget request.
// They travel in one string, `1.dawn.7.1.1` (on.daily.hour.streak.milestone). Anything malformed is off.
export type DailyMode = 'dawn' | 'time' | 'off';

export interface NotifyPrefs {
	/** Nothing is stored or sent by the Worker while this is false. */
	on: boolean;
	/** The daily nudge: at dawn, at a fixed local hour, or not at all. */
	daily: DailyMode;
	/** Local hour of the nudge when `daily` is `time`. */
	hour: number;
	/** Evening reminder when today still has no session and a streak is running. */
	streak: boolean;
	/** A note when the next milestone is 3 or 1 species away. */
	milestone: boolean;
}

export const NOTIFY_DEFAULTS: NotifyPrefs = { on: false, daily: 'dawn', hour: 7, streak: true, milestone: true };

export const DAILY_MODES: readonly { value: DailyMode; label: string }[] = [
	{ value: 'dawn', label: 'At dawn' },
	{ value: 'time', label: 'At a set time' },
	{ value: 'off', label: 'No daily nudge' },
];

const flag = (raw: string | undefined, fallback: boolean): boolean =>
	raw === '1' ? true : raw === '0' ? false : fallback;

export function parseNotify(raw: string | null | undefined): NotifyPrefs {
	const [on, daily, hour, streak, milestone] = (raw ?? '').split('.');
	if (on !== '1') return { ...NOTIFY_DEFAULTS };
	const mode = DAILY_MODES.find((m) => m.value === daily)?.value ?? NOTIFY_DEFAULTS.daily;
	const h = /^\d{1,2}$/.test(hour ?? '') ? Number(hour) : NOTIFY_DEFAULTS.hour;
	return {
		on: true,
		daily: mode,
		hour: h <= 23 ? h : NOTIFY_DEFAULTS.hour,
		streak: flag(streak, NOTIFY_DEFAULTS.streak),
		milestone: flag(milestone, NOTIFY_DEFAULTS.milestone),
	};
}

/** Empty while off, so that a phone that never opted in sends nothing. */
export function serializeNotify(prefs: NotifyPrefs): string {
	if (!prefs.on) return '';
	return ['1', prefs.daily, prefs.hour, prefs.streak ? 1 : 0, prefs.milestone ? 1 : 0].join('.');
}
