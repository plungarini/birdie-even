import type { Hono } from 'hono';
import { corsHeaders } from '../lib/cors';
import { composeWidget } from '../lib/widget';
import type { Env } from '../types';

export function registerWidgetRoute(app: Hono<{ Bindings: Env }>): void {
	// GET /widget?view=today&cell=45.5,9&tz=Europe/Rome... (public/widget/manifest.json). Always 200.
	app.get('/widget', async (c) => {
		const body = await composeWidget(c.env, c.req.query());
		return c.json(body, 200, { ...corsHeaders(c.env.ALLOWED_ORIGIN), 'Cache-Control': 'no-store' });
	});
}
