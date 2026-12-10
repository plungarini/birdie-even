import type { Hono } from 'hono';
import { dueEvent, notificationFor } from '../lib/notify/due';
import { RECIPIENT_PATTERN, recipients } from '../lib/notify/recipient';
import { loadToday } from '../lib/widget/data';
import { localDate } from '../shared/zone';
import type { Env } from '../types';

const NONE = { notification: null };
const MAX_RECEIVED = 64;

export function registerNotificationsRoute(app: Hono<{ Bindings: Env }>): void {
	// POST /notifications, polled by the Even app: { receivedIds } in, at most one { notification } out.
	app.post('/notifications', async (c) => {
		const headers = { 'Cache-Control': 'no-store' };
		const rid = c.req.header('X-EvenHub-Recipient-Id') ?? '';
		const store = recipients(c.env);
		if (!store || !RECIPIENT_PATTERN.test(rid)) return c.json(NONE, 200, headers);
		const body = await c.req.json<{ receivedIds?: unknown }>().catch(() => ({}) as { receivedIds?: unknown });
		const received = Array.isArray(body.receivedIds)
			? body.receivedIds.filter((id): id is string => typeof id === 'string' && id.length <= 256).slice(0, MAX_RECEIVED)
			: [];
		const recipient = await store.take(rid, received);
		if (!recipient) return c.json(NONE, 200, headers);
		const now = Date.now();
		const event = dueEvent(recipient, recipient.acked, now);
		if (!event) return c.json(NONE, 200, headers);
		let bird: string | null = null;
		if (event.kind === 'daily') {
			const [lat, lng] = recipient.cell.split(',').map(Number);
			if (Number.isFinite(lat) && Number.isFinite(lng)) {
				bird = (await loadToday(c.env, { lat, lng }, localDate(now, recipient.tz), recipient.lang))?.commonName ?? null;
			}
		}
		return c.json({ notification: notificationFor(event, recipient, now, { bird }) }, 200, headers);
	});
}
