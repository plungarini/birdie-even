// Data only: the views the user can pick and the prefs of each. The first option list entry is not the
// default, `default` is. Adding a view: an entry here, a server view and (if it has prefs) a phone panel.
import type { DaypartPref, WidgetViewId } from './types';

export interface PrefDef {
	key: string;
	label: string;
	/** A toggle's values are '1' and '0'. */
	kind: 'toggle' | 'choice';
	default: string;
	options: readonly { value: string; label: string }[];
}

export interface ViewCatalogEntry {
	id: WidgetViewId;
	label: string;
	tagline: string;
	prefs: readonly PrefDef[];
}

const ON_OFF = [
	{ value: '1', label: 'On' },
	{ value: '0', label: 'Off' },
] as const;

export const WIDGET_VIEWS = [
	{
		id: 'today',
		label: 'Today board',
		tagline: 'Bird of the day, with its rarity and your week',
		prefs: [
			{ key: 'fact', label: 'Fun fact', kind: 'toggle', default: '1', options: ON_OFF },
			{ key: 'dawn', label: 'Dawn verdict', kind: 'toggle', default: '1', options: ON_OFF },
		],
	},
	{
		id: 'life',
		label: 'Life-list ring',
		tagline: 'How close you are to your next milestone',
		prefs: [
			{
				key: 'goal',
				label: 'Ring shows',
				kind: 'choice',
				default: 'milestone',
				options: [
					{ value: 'milestone', label: 'Next milestone' },
					{ value: 'week', label: 'This week' },
				],
			},
		],
	},
	{
		id: 'dawn',
		label: 'Dawn chorus',
		tagline: 'When to step out and listen',
		prefs: [
			{
				key: 'units',
				label: 'Units',
				kind: 'choice',
				default: 'metric',
				options: [
					{ value: 'metric', label: 'Metric' },
					{ value: 'imperial', label: 'Imperial' },
				],
			},
			{
				key: 'window',
				label: 'Listening window',
				kind: 'choice',
				default: 'best',
				options: [
					{ value: 'best', label: 'Best hours' },
					{ value: 'sunrise', label: 'Around sunrise' },
				],
			},
		],
	},
] as const satisfies readonly ViewCatalogEntry[];

export const DEFAULT_VIEW: WidgetViewId = 'today';

export const DAYPART_OPTIONS: readonly { value: DaypartPref; label: string }[] = [
	{ value: 'auto', label: 'Follow the sun' },
	{ value: 'day', label: 'Always day' },
	{ value: 'night', label: 'Always night' },
];
