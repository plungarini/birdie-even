// The options of one view, drawn from the catalog: a new view's prefs need no new component.
import { WIDGET_VIEWS, type PrefDef, type WidgetPrefs, type WidgetViewId } from '../../../server/shared/widget';

function PrefField({ def, value, onChange }: { def: PrefDef; value: string; onChange: (value: string) => void }) {
	if (def.kind === 'toggle') {
		return (
			<label className="birdie-widget__toggle">
				<span className="birdie-setting-label">{def.label}</span>
				<input
					type="checkbox"
					checked={value === '1'}
					onChange={(event) => onChange(event.currentTarget.checked ? '1' : '0')}
					className="birdie-checkbox cursor-pointer"
				/>
			</label>
		);
	}
	return (
		<label className="birdie-field">
			<span className="birdie-setting-label">{def.label}</span>
			<select value={value} onChange={(event) => onChange(event.currentTarget.value)} className="birdie-input">
				{def.options.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</label>
	);
}

export function PrefsPanel({
	view,
	prefs,
	onChange,
}: {
	view: WidgetViewId;
	prefs: WidgetPrefs;
	onChange: (prefs: WidgetPrefs) => void;
}) {
	const defs: readonly PrefDef[] = WIDGET_VIEWS.find((v) => v.id === view)?.prefs ?? [];
	const values = prefs[view] as Record<string, string>;
	return (
		<>
			{defs.map((def) => (
				<PrefField
					key={`${view}.${def.key}`}
					def={def}
					value={values[def.key]}
					onChange={(value) => onChange({ ...prefs, [view]: { ...values, [def.key]: value } })}
				/>
			))}
		</>
	);
}
