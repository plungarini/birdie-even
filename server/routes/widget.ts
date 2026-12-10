import type { Hono } from 'hono';
import { corsHeaders } from '../lib/cors';
import { rememberRecipient } from '../lib/notify/recipient';
import { composeWidget } from '../lib/widget';
import type { Env } from '../types';

export function registerWidgetRoute(app: Hono<{ Bindings: Env }>): void {
	// GET /widget?view=today&cell=45.5,9&tz=Europe/Rome... (public/widget/manifest.json). Always 200.
	app.get('/widget', async (c) => {
		const query = c.req.query();
		// Only a phone that opted in (`nf` not empty) is stored; an empty `nf` forgets it. Never delays the answer.
		const remembered = rememberRecipient(c.env, c.req.header('X-EvenHub-Recipient-Id'), query);
		try {
			c.executionCtx.waitUntil(remembered);
		} catch {
			await remembered; // no execution context outside workerd (tests)
		}
		const body = await composeWidget(c.env, query);
		return c.json(body, 200, { ...corsHeaders(c.env.ALLOWED_ORIGIN), 'Cache-Control': 'no-store' });
	});
}
