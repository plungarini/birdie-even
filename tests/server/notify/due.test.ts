import { describe, expect, it } from 'vitest';
import { dueEvent, notificationFor, pendingEvents, type RecipientState } from '../../../server/lib/notify/due';
import { life } from '../../support/widget';

// Thu 10 Dec 2026, Milan. Sunrise is about 07:40 local.
const base: RecipientState = { nf: '1.dawn.7.1.1', life: life(), tz: 'Europe/Rome', cell: '45.5,9', lang: 'en' };
const at = (iso: string) => Date.parse(iso);

describe('pendingEvents', () => {
	it('has nothing while notifications are off', () => {
		expect(pendingEvents({ ...base, nf: '' }, at('2026-12-10T07:00:00Z'))).toEqual([]);
	});

	it('puts the dawn nudge 30 minutes before sunrise, open for three hours', () => {
		const [daily] = pendingEvents(base, at('2026-12-10T07:00:00Z'));
		expect(daily.id).toBe('daily-2026-12-10');
		expect(daily.end - daily.start).toBe(3 * 3_600_000);
		expect(new Date(daily.start).toISOString()).toMatch(/T06:[0-5]\d/);
	});

	it('uses the chosen hour for a timed nudge', () => {
		const [daily] = pendingEvents({ ...base, nf: '1.time.9.0.0' }, at('2026-12-10T07:00:00Z'));
		expect(new Date(daily.start).toISOString()).toBe('2026-12-10T08:00:00.000Z');
	});

	it('has no daily event when the daily nudge is off', () => {
		expect(pendingEvents({ ...base, nf: '1.off.7.0.0' }, at('2026-12-10T07:00:00Z'))).toEqual([]);
	});
});

describe('streak reminder', () => {
	// Fri 11 Dec 2026 is in 2026-W50; the life blob's last active week decides whether this week has a session.
	const friday = at('2026-12-11T19:30:00+01:00');
	const lastWeek = life({ lastWeek: '2026-W49', streak: 3, count: 40 });

	it('fires on a weekend evening while this week has no session', () => {
		const event = dueEvent({ ...base, nf: '1.off.7.1.0', life: lastWeek }, [], friday);
		expect(event?.id).toBe('streak-2026-12-11');
		expect(notificationFor(event!, { ...base, life: lastWeek }, friday, { bird: null }).description).toContain(
			'3-week streak',
		);
	});

	it('stays quiet once this week has a session', () => {
		expect(dueEvent({ ...base, nf: '1.off.7.1.0', life: life({ lastWeek: '2026-W50' }) }, [], friday)).toBeNull();
	});

	it('stays quiet early in the week and before the evening', () => {
		const state = { ...base, nf: '1.off.7.1.0', life: lastWeek };
		expect(dueEvent(state, [], at('2026-12-08T19:30:00+01:00'))).toBeNull();
		expect(dueEvent(state, [], at('2026-12-11T12:00:00+01:00'))).toBeNull();
	});
});

describe('milestone note', () => {
	it('fires with 3 or 1 species to go, once per count', () => {
		const state = { ...base, nf: '1.off.7.0.1', life: life({ count: 47 }) };
		const event = dueEvent(state, [], at('2026-12-10T10:00:00+01:00'));
		expect(event?.id).toBe('milestone-50-3');
		expect(notificationFor(event!, state, at('2026-12-10T10:00:00+01:00'), { bird: null }).description).toBe(
			'3 more species to reach 50 on your life list.',
		);
		expect(dueEvent({ ...state, life: life({ count: 45 }) }, [], at('2026-12-10T10:00:00+01:00'))).toBeNull();
	});
});

describe('dueEvent', () => {
	const now = at('2026-12-10T07:30:00+01:00');

	it('hands out the daily nudge inside its window', () => {
		expect(dueEvent(base, [], now)?.kind).toBe('daily');
	});

	it('skips an acknowledged event and an expired one', () => {
		const quiet = { ...base, nf: '1.dawn.7.1.0' };
		expect(dueEvent(quiet, ['daily-2026-12-10'], now)).toBeNull();
		expect(dueEvent(quiet, [], at('2026-12-10T12:00:00+01:00'))).toBeNull();
	});

	it('words the daily nudge with the bird and the sunrise', () => {
		const event = dueEvent(base, [], now)!;
		const note = notificationFor(event, base, now, { bird: 'European Robin' });
		expect(note).toMatchObject({ available: true, id: 'daily-2026-12-10', title: 'Time to listen' });
		expect(note.description).toMatch(/^Bird of the day: European Robin\. Sunrise at 0[78]:\d\d\.$/);
	});
});
