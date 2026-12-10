import { DAYPART_OPTIONS, parseDaypartPref, type DaypartPref } from '../../../server/shared/widget';

export function DaypartField({ value, onChange }: { value: DaypartPref; onChange: (value: DaypartPref) => void }) {
	return (
		<label className="birdie-field">
			<span className="birdie-setting-label">Day and night</span>
			<select
				value={value}
				onChange={(event) => onChange(parseDaypartPref(event.currentTarget.value))}
				className="birdie-input"
			>
				{DAYPART_OPTIONS.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
			<span className="birdie-setting-help">The widget has a dimmer night version.</span>
		</label>
	);
}
