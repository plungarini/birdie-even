import type { Hono } from 'hono';
import { buildBirdImageUrl } from '../lib/bird-image';
import { corsHeaders } from '../lib/cors';
import { userAgent } from '../lib/user-agent';
import type { Env } from '../types';

const ONE_DAY = 86_400;

// The glasses HUD reads image bytes with fetch(), and the upstream sends no CORS
// headers, so relay it from here. Plain <img> tags use the upstream URL directly.
export function registerBirdImageRoute(app: Hono<{ Bindings: Env }>): void {
	app.get('/bird-image/:name', async (c) => {
		const name = c.req.param('name');
		const cors = corsHeaders(c.env.ALLOWED_ORIGIN);
		if (!/^[\p{L} .-]{1,80}$/u.test(name)) return c.text('Invalid name', 400, cors);

		const upstream = await fetch(buildBirdImageUrl(name), {
			headers: { 'User-Agent': userAgent(c.env.BIRDIE_CONTACT) },
		});
		const contentType = upstream.headers.get('content-type') ?? '';
		if (!upstream.ok || !contentType.startsWith('image/')) {
			console.warn(`[birdie-proxy] bird image ${name}: upstream ${upstream.status} ${contentType}`);
			return c.text('Upstream error', upstream.status === 404 ? 404 : 502, cors);
		}

		return new Response(upstream.body, {
			headers: {
				...cors,
				'Content-Type': contentType,
				'Cache-Control': `public, max-age=${ONE_DAY}`,
			},
		});
	});
}
