import type { Hono } from 'hono';
import { DEFAULT_BOTD_VERSION, pickBirdOfTheDay, snapToCell, type Stats } from '../lib/bird-of-the-day';
import { corsHeaders } from '../lib/cors';
import { userAgent } from '../lib/user-agent';
import { resolveBotdConfig } from '../shared/botd-config';
import { parseBotdEnv } from '../shared/botd-env';
import type { Env } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS_OFF = 3; // the client's local date, near today

export function registerBirdOfTheDayRoute(app: Hono<{ Bindings: Env }>): void {
	// GET /bird-of-the-day?lat=45.5&lng=9&date=2026-12-10&lang=it
	app.get('/bird-of-the-day', async (c) => {
		const cors = corsHeaders(c.env.ALLOWED_ORIGIN);
		const lat = Number(c.req.query('lat') ?? NaN);
		const lng = Number(c.req.query('lng') ?? NaN);
		const date = c.req.query('date') ?? '';
		const lang = c.req.query('lang') ?? 'en';

		if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
			return c.json({ error: 'lat/lng required and must be valid coordinates' }, 400, cors);
		}
		const time = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
		if (!(Math.abs(time - Date.now()) <= MAX_DAYS_OFF * DAY_MS)) {
			return c.json({ error: 'date must be YYYY-MM-DD and close to today' }, 400, cors);
		}
		if (!/^[a-z]{2,3}$/.test(lang)) return c.json({ error: 'invalid lang' }, 400, cors);

		const cfg = resolveBotdConfig(parseBotdEnv(c.env));
		const run = {
			cfg,
			version: c.env.BOTD_VERSION?.trim() || DEFAULT_BOTD_VERSION,
			userAgent: userAgent(c.env.BIRDIE_CONTACT),
		};
		const stats: Stats = { fetches: 0, cacheOps: 0, degraded: false, cached: false };
		try {
			const pick = await pickBirdOfTheDay(snapToCell(lat, lng, cfg), date, lang, run, stats);
			console.log(`[birdie-proxy] botd ${date} ${pick?.scientificName ?? 'none'} ${JSON.stringify(stats)}`);
			const headers = { ...cors, 'X-Botd-Stats': JSON.stringify(stats) };
			if (!pick) return c.json({ error: 'no birds known here' }, 404, headers);
			return c.json({ ...pick, config: cfg }, 200, {
				...headers,
				'Cache-Control': `public, max-age=${stats.degraded ? 600 : 3600}`,
			});
		} catch (err) {
			console.warn('[birdie-proxy] botd failed', err instanceof Error ? err.message : err, JSON.stringify(stats));
			return c.json({ error: 'upstream error' }, 502, cors);
		}
	});
}
