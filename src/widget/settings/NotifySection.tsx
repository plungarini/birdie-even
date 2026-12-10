// The glasses reminders, their own Settings section (not part of the Dashboard widget). Off by default.
import { Card } from 'even-toolkit/web';
import { useSyncExternalStore } from 'react';
import { DAILY_MODES, type DailyMode, type NotifyPrefs } from '../../../server/shared/widget';
import { getWidgetSettings, subscribeWidgetSettings, updateWidgetSettings } from '../store';
import { SelectGroup, SwitchRow } from './SettingRow';

/** Where the Home reminders card's deep link lands. */
export const NOTIFY_ANCHOR = 'birdie-notifications';

const SEND_OPTIONS = DAILY_MODES.filter((mode) => mode.value !== 'off');

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
	value: String(hour),
	label: `${String(hour).padStart(2, '0')}:00`,
}));

export function NotifySection() {
	const { notify } = useSyncExternalStore(subscribeWidgetSettings, getWidgetSettings);
	const set = (patch: Partial<NotifyPrefs>) => updateWidgetSettings({ notify: { ...notify, ...patch } });
	return (
		<section id={NOTIFY_ANCHOR} className="flex flex-col gap-3">
			<p className="birdie-section-title">Reminders</p>
			<Card padding="none" className="birdie-surface-card">
				<div className="birdie-card-body flex flex-col gap-4">
					<SwitchRow
						label="Glasses reminders"
						hint="Nudges to go and listen."
						checked={notify.on}
						onChange={(on) => set({ on })}
					/>
					{notify.on ? (
						<>
							<div className="flex flex-col gap-2.5">
								<SwitchRow
									label="Daily nudge"
									hint="The bird of the day, before you head out."
									checked={notify.daily !== 'off'}
									onChange={(on) => set({ daily: on ? 'dawn' : 'off' })}
								/>
								{notify.daily !== 'off' ? (
									<SelectGroup
										selects={[
											{
												key: 'when',
												value: notify.daily,
												options: SEND_OPTIONS,
												onChange: (daily) => set({ daily: daily as DailyMode }),
											},
											...(notify.daily === 'time'
												? [
														{
															key: 'hour',
															value: String(notify.hour),
															options: HOUR_OPTIONS,
															onChange: (hour: string) => set({ hour: Number(hour) }),
														},
													]
												: []),
										]}
									/>
								) : null}
							</div>
							<SwitchRow
								label="Streak"
								hint="A weekend nudge to keep it."
								checked={notify.streak}
								onChange={(streak) => set({ streak })}
							/>
							<SwitchRow
								label="Milestones"
								hint="When the next one is close."
								checked={notify.milestone}
								onChange={(milestone) => set({ milestone })}
							/>
						</>
					) : null}
					<p className="birdie-setting-help">
						Also turn them on in the Even app (Settings, Notifications). To send them, Birdie keeps your choices, time
						zone, rough area and life list totals on its server until you turn this off.
					</p>
				</div>
			</Card>
		</section>
	);
}
