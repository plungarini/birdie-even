import { Card } from 'even-toolkit/web';
import { useSyncExternalStore } from 'react';
import { WidgetPreview } from '../preview';
import { getWidgetSettings, subscribeWidgetSettings, updateWidgetSettings } from '../store';
import { DaypartField } from './DaypartField';
import { PrefsPanel } from './PrefsPanel';
import { ViewPicker } from './ViewPicker';
import './widget-section.css';

export function WidgetSection() {
	const { view, prefs, daypart } = useSyncExternalStore(subscribeWidgetSettings, getWidgetSettings);
	return (
		<section className="flex flex-col gap-3">
			<p className="birdie-section-title">Widget</p>
			<Card padding="none" className="birdie-surface-card">
				<div className="birdie-card-body flex flex-col gap-4">
					<p className="birdie-setting-help">
						Add Birdie to the glasses Dashboard from the Even app, then choose what it shows. Changes save
						immediately.
					</p>
					<WidgetPreview />
					<ViewPicker value={view} onChange={(next) => updateWidgetSettings({ view: next })} />
					<PrefsPanel view={view} prefs={prefs} onChange={(next) => updateWidgetSettings({ prefs: next })} />
					<DaypartField value={daypart} onChange={(next) => updateWidgetSettings({ daypart: next })} />
				</div>
			</Card>
		</section>
	);
}
