import { beforeEach, describe, expect, it } from 'vitest';
import {
	getWidgetSettings,
	hydrateWidgetSettings,
	resetWidgetSettings,
	updateWidgetSettings,
} from '../../../src/widget/store';

const stored = (values: Record<string, string>) => async (key: string) => values[key] ?? '';

describe('widget settings', () => {
	beforeEach(resetWidgetSettings);

	it('defaults to the Today board following the sun', () => {
		expect(getWidgetSettings()).toMatchObject({ view: 'today', daypart: 'auto' });
	});

	it('loads the stored choices and drops invalid ones', async () => {
		await hydrateWidgetSettings(
			stored({ 'birdie.widget.view': 'life', 'birdie.widget.daypart': 'noon', 'birdie.widget.prefs': 'life.goal:week' }),
		);
		expect(getWidgetSettings()).toMatchObject({ view: 'life', daypart: 'auto' });
		expect(getWidgetSettings().prefs.life.goal).toBe('week');
	});

	it('keeps a choice made before the stored ones arrived', async () => {
		updateWidgetSettings({ view: 'dawn' });
		await hydrateWidgetSettings(stored({ 'birdie.widget.view': 'life', 'birdie.widget.daypart': 'night' }));
		expect(getWidgetSettings()).toMatchObject({ view: 'dawn', daypart: 'night' });
	});

	it('uses the defaults when storage fails', async () => {
		await hydrateWidgetSettings(async () => Promise.reject(new Error('no storage')));
		expect(getWidgetSettings().view).toBe('today');
	});
});
