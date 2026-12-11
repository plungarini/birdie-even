import { describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { rememberRecipient } from '../../../server/lib/notify/recipient';
import type { RecipientStore } from '../../../server/lib/notify/store';
import { registerNotificationsRoute } from '../../../server/routes/notifications';
import type { Env } from '../../../server/types';
import { env as upstreamEnv, life, stubUpstreams } from '../../support/widget';

const RID = 'rid-12345678';

function binding(initial: Record<string, unknown> | null = null) {
	const store: RecipientStore = {
		save: vi.fn(async () => {}),
		remove: vi.fn(async () => {}),
		take: vi.fn(async () => (initial as never) ?? null),
	};
	const env = { ...upstreamEnv, RECIPIENTS: { idFromName: () => 'all', get: () => store } };
	return { store, env: env as unknown as Env };
}

describe('rememberRecipient', () => {
	it('stores an opted-in phone and forgets one that opted out', async () => {
		const { store, env } = binding();
		await rememberRecipient(env, RID, {
			nf: '1.dawn.7.1.1',
			tz: 'Europe/Rome',
			cell: '45.5,9',
			lang: 'it',
			life: life(),
		});
		expect(store.save).toHaveBeenCalledWith(
			RID,
			expect.objectContaining({ nf: '1.dawn.7.1.1', tz: 'Europe/Rome', cell: '45.5,9' }),
		);
		await rememberRecipient(env, RID, { nf: '' });
		expect(store.remove).toHaveBeenCalledWith(RID);
	});

	it('does nothing without the header, a valid id, or the parameter', async () => {
		const { store, env } = binding();
		await rememberRecipient(env, undefined, { nf: '1.dawn.7.1.1' });
		await rememberRecipient(env, 'short', { nf: '1.dawn.7.1.1' });
		await rememberRecipient(env, RID, { tz: 'UTC' });
		expect(store.save).not.toHaveBeenCalled();
		expect(store.remove).not.toHaveBeenCalled();
	});
});

describe('POST /notifications', () => {
	const app = (env: Env) => {
		const hono = new Hono<{ Bindings: Env }>();
		registerNotificationsRoute(hono);
		return (body: unknown, headers: Record<string, string> = { 'X-EvenHub-Recipient-Id': RID }) =>
			hono.request('/notifications', { method: 'POST', body: JSON.stringify(body), headers }, env);
	};

	it('answers with no notification for an unknown or invalid recipient', async () => {
		const { env } = binding();
		const post = app(env);
		expect(await (await post({ receivedIds: [] })).json()).toEqual({ notification: null });
		expect(await (await post({}, {})).json()).toEqual({ notification: null });
	});

	it('hands out the due event and passes the acknowledged ids on', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-12-10T06:45:00Z'));
		stubUpstreams();
		const { store, env } = binding({
			nf: '1.time.7.0.0',
			life: life(),
			tz: 'Europe/Rome',
			cell: '',
			lang: 'en',
			acked: [],
		});
		try {
			const res = await app(env)({ receivedIds: ['daily-2026-12-09'] });
			expect(store.take).toHaveBeenCalledWith(RID, ['daily-2026-12-09']);
			expect(res.headers.get('Cache-Control')).toBe('no-store');
			expect(await res.json()).toMatchObject({ notification: { available: true, id: 'daily-2026-12-10' } });
		} finally {
			vi.useRealTimers();
		}
	});
});
