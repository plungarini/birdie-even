// Shared rows of the widget and reminder settings: a label, a one-line hint, and a switch or a dropdown.
import { Select, Toggle } from 'even-toolkit/web';
import type { ReactNode } from 'react';

/** A label with its hint on the left, the control on the right. */
export function SettingRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
	return (
		<div className="flex items-center justify-between gap-4">
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="birdie-setting-label">{label}</span>
				{hint ? <span className="birdie-setting-help">{hint}</span> : null}
			</div>
			{children}
		</div>
	);
}

export function SwitchRow({
	label,
	hint,
	checked,
	onChange,
}: {
	label: string;
	hint?: string;
	checked: boolean;
	onChange: (on: boolean) => void;
}) {
	return (
		<SettingRow label={label} hint={hint}>
			<Toggle checked={checked} onChange={onChange} />
		</SettingRow>
	);
}

/** The label above a toolkit dropdown. */
export function SelectField({
	label,
	hint,
	value,
	options,
	onChange,
}: {
	label: string;
	hint?: string;
	value: string;
	options: readonly { value: string; label: string }[];
	onChange: (value: string) => void;
}) {
	return (
		<div className="flex flex-col gap-1.5">
			<span className="birdie-setting-label">{label}</span>
			<Select value={value} onValueChange={onChange} options={[...options]} />
			{hint ? <span className="birdie-setting-help">{hint}</span> : null}
		</div>
	);
}

/** One or two dropdowns in a single rounded block, split by a divider. */
export function SelectGroup({
	selects,
}: {
	selects: {
		key: string;
		value: string;
		options: readonly { value: string; label: string }[];
		onChange: (value: string) => void;
	}[];
}) {
	return (
		<div className="birdie-select-group">
			{selects.map((select) => (
				<Select key={select.key} value={select.value} onValueChange={select.onChange} options={[...select.options]} />
			))}
		</div>
	);
}
