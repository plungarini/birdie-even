import { WIDGET_VIEWS, type WidgetViewId } from '../../../server/shared/widget';

export function ViewPicker({ value, onChange }: { value: WidgetViewId; onChange: (view: WidgetViewId) => void }) {
	return (
		<div role="radiogroup" aria-label="Widget view" className="birdie-widget__views">
			{WIDGET_VIEWS.map((view) => (
				<label key={view.id} className="birdie-widget__view">
					<input
						type="radio"
						name="birdie-widget-view"
						value={view.id}
						checked={view.id === value}
						onChange={() => onChange(view.id)}
					/>
					<span>
						<span className="birdie-setting-label">{view.label}</span>
						<span className="birdie-setting-help birdie-widget__tagline">{view.tagline}</span>
					</span>
				</label>
			))}
		</div>
	);
}
