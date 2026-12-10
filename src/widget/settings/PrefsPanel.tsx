// The options of one view, drawn from the catalog: a new view's prefs need no new component.
import { WIDGET_VIEWS, type PrefDef, type WidgetPrefs, type WidgetViewId } from '../../../server/shared/widget';
import { SelectField, SwitchRow } from './SettingRow';

function PrefField({ def, value, onChange }: { def: PrefDef; value: string; onChange: (value: string) => void }) {
	if (def.kind === 'toggle') {
		return (
			<SwitchRow
				label={def.label}
				hint={def.hint}
				checked={value === '1'}
				onChange={(on) => onChange(on ? '1' : '0')}
			/>
		);
	}
	return <SelectField label={def.label} hint={def.hint} value={value} options={def.options} onChange={onChange} />;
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
