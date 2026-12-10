import { SegmentedControl } from 'even-toolkit/web';
import { useState } from 'react';
import { WIDGET_INTERVAL_S, type WidgetViewMode } from '../../../server/shared/widget';
import { PreviewCanvas } from './PreviewCanvas';
import { usePreview } from './usePreview';

const MODES = [
	{ value: 'card', label: 'Card' },
	{ value: 'expanded', label: 'Expanded' },
];

export function WidgetPreview() {
	const [mode, setMode] = useState<WidgetViewMode>('card');
	const { preview, loading } = usePreview();
	const credit = preview?.response.meta?.attribution;

	return (
		<div className="birdie-widget__preview">
			<div className="birdie-widget__toolbar">
				<SegmentedControl size="small" options={MODES} value={mode} onValueChange={(v) => setMode(v as WidgetViewMode)} />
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
