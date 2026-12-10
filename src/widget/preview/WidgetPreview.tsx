import { SegmentedControl } from 'even-toolkit/web';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { WIDGET_INTERVAL_S, type WidgetDaypart, type WidgetViewMode } from '../../../server/shared/widget';
import { getWidgetSettings, subscribeWidgetSettings } from '../store';
import { PreviewCanvas } from './PreviewCanvas';
import { usePreview } from './usePreview';

const MODES = [
	{ value: 'card', label: 'Card' },
	{ value: 'expanded', label: 'Expanded' },
];
const DAYPARTS = [
	{ value: 'day', label: 'Day' },
	{ value: 'night', label: 'Night' },
];

const clockDaypart = (hour = new Date().getHours()): WidgetDaypart => (hour >= 6 && hour < 20 ? 'day' : 'night');

export function WidgetPreview() {
	const { daypart: forced } = useSyncExternalStore(subscribeWidgetSettings, getWidgetSettings);
	const [mode, setMode] = useState<WidgetViewMode>('card');
	// Null: show exactly what the glasses would get now.
	const [picked, setPicked] = useState<WidgetDaypart | null>(null);
	useEffect(() => setPicked(null), [forced]);
	const { preview, loading } = usePreview(picked);
	const shown = picked ?? (forced === 'auto' ? (preview?.response.meta?.daypart ?? clockDaypart()) : forced);
	const credit = preview?.response.meta?.attribution;

	return (
		<div className="birdie-widget__preview">
			<div className="birdie-widget__toolbar">
				<SegmentedControl size="small" options={MODES} value={mode} onValueChange={(v) => setMode(v as WidgetViewMode)} />
				<SegmentedControl size="small" options={DAYPARTS} value={shown} onValueChange={(v) => setPicked(v as WidgetDaypart)} />
			</div>
			<PreviewCanvas response={preview?.response ?? null} mode={mode} />
			<p className="birdie-setting-help" aria-live="polite">
				{loading ? 'Updating preview…' : preview?.sample ? 'Sample content: the preview could not be loaded. ' : ''}
				{!loading && `The Dashboard refreshes about every ${WIDGET_INTERVAL_S / 60} minutes.`}
			</p>
			{credit ? <p className="birdie-setting-help">Photo: {credit}</p> : null}
		</div>
	);
}
