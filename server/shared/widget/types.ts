// Contract of the Dashboard widget, shared by the Worker, the phone app and the layout generator.

export type WidgetViewId = 'today' | 'life' | 'dawn';

/** Text containers. Card and Expanded each have their own date, footer, body and centred message, sized to the view. */
export type TextField =
	| 'dateC'
	| 'dateE'
	| 'footC'
	| 'footE'
	| 'midC'
	| 'midE'
	| 'name'
	| 'info'
	| 'bodyC'
	| 'bodyE'
	| 'side'
	| 'sideDim';
/** `logoL` and `logoR` are the halves of the header logomark. */
export type ImageField = 'logoL' | 'logoR' | 'art' | 'strip';

/** What a view returns. The header and the footer's frame are the composer's, the same on every screen. */
export interface SlotFill {
	/** Lines are separated by `\n`; too long ones are cut by the composer. */
	text: Partial<Record<'name' | 'info' | 'side' | 'sideDim', string>> & {
		/** Lines, each cut to the width of the view (or text that wraps by itself, when a string). */
		body?: string | string[];
		/** Expanded's body when it should say more than the Card's. */
		bodyWide?: string | string[];
	};
	/** Status screens: centred lines in the middle of the board; the bird, body and side column stay empty. */
	mid?: string[];
	/** Base64 8-bit BMP, exactly the size of IMAGE_SIZES[field]. */
	images: Partial<Record<'art' | 'strip', string>>;
	/** Left side of the footer. */
	foot?: string;
}

/** `blank` feeds the parked text containers of the Card, `park` (a black 20x20 BMP) its parked image. */
export type ResponseField = TextField | ImageField | 'blank' | 'park';

/** Not bound to any container: only the settings preview reads it. */
export interface WidgetMeta {
	view: WidgetViewId;
	/** Photo credit, shown under the preview. */
	attribution: string | null;
	/** True when upstream failed and the last good answer is served. */
	stale: boolean;
}

export type WidgetResponse = Record<ResponseField, string> & { meta?: WidgetMeta };

/**
 * The life list as the phone mirrors it, `|`-separated in this order (lists use `,` for days and `;` for species),
 * under 400 bytes: count|streak|lastWeek|newThisWeek|activeDays|species|points|bestStreak
 */
export interface LifeBlob {
	count: number;
	streak: number;
	/** ISO week key of the last active week, e.g. `2026-W50`. `streak` and `newThisWeek` belong to it. */
	lastWeek: string;
	newThisWeek: number;
	/** Last active local days, `YYYY-MM-DD`, at most 7. */
	activeDays: string[];
	/** Scientific names of the latest species, newest first, at most 3. */
	species: string[];
	points: number;
	bestStreak: number;
}

/** Query parameters of GET /widget. Each one but `at` is also a manifest config entry of the same name. */
export type WidgetParam = 'view' | 'p' | 'cell' | 'lang' | 'tz' | 'life' | 'nf';

/** Bridge storage key behind each parameter. */
export const WIDGET_STORAGE_KEYS: Record<WidgetParam, string> = {
	view: 'birdie.widget.view',
	/** Per-view prefs, see prefs.ts. */
	p: 'birdie.widget.prefs',
	/** `lat,lng` of the Bird-of-the-day cell, never the raw place. */
	cell: 'birdie.widget.cell',
	lang: 'birdie.widget.lang',
	/** IANA time zone. */
	tz: 'birdie.widget.tz',
	/** LifeBlob. */
	life: 'birdie.widget.life',
	/** Notification choices, see notify.ts. Empty while they are off. */
	nf: 'birdie.widget.notify',
};

/** Preview only: ISO instant to render instead of now. Not in the manifest. */
export const PREVIEW_TIME_PARAM = 'at';

export const WIDGET_URL = 'https://birdie-even.plungarini.workers.dev/widget';
export const WIDGET_INTERVAL_S = 900;
/** The Even app polls this for notifications; the Worker only does work when one is due. */
export const NOTIFY_URL = 'https://birdie-even.plungarini.workers.dev/notifications';
export const NOTIFY_INTERVAL_S = 300;
