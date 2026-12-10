// The request the Even app will make, built from the committed manifest, against the real app.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../../server/index';
import { WIDGET_STORAGE_KEYS, WIDGET_VIEWS } from '../../../server/shared/widget';
import type { WidgetResponse } from '../../../server/shared/widget';
import { expectValid, life, stubUpstreams } from '../../support/widget';

// server/index also mounts the xeno-canto proxy, which reads `caches` as it loads.
vi.hoisted(() => vi.stubGlobal('caches', { default: {} }));

const manifest = JSON.parse(readFileSync(new URL('../../../public/widget/manifest.json', import.meta.url), 'utf8'));
const env = { ALLOWED_ORIGIN: '*' };

async function request(storage: Partial<Record<keyof typeof WIDGET_STORAGE_KEYS, string>>) {
	const stored = new Map(
		Object.entries(storage).map(([param, value]) => [WIDGET_STORAGE_KEYS[param as 'view'], value]),
	);
	const query = new URLSearchParams();
	for (const [name, { from }] of Object.entries<{ from: string }>(manifest.data.request.query)) {
		const value = stored.get(manifest.config[from.replace('config.', '')].source.localStorage);
		if (value) query.set(name, value);
	}
	const url = new URL(manifest.data.request.url);
	const response = await app.request(`${url.pathname}?${query}`, {}, env);
	return { response, body: await response.text() };
}

const full = { cell: '45.5,9', tz: 'Europe/Rome', lang: 'en', life: life() };
const states = {
	normal: full,
	'long texts': { ...full, lang: 'de' },
	'new user': { ...full, life: life({ count: 0, species: [], activeDays: [], points: 0, streak: 0 }) },
	'nothing mirrored': {},
};

beforeEach(() => {
	vi.useRealTimers();
	vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-10T11:00:00Z') });
});

describe.each(WIDGET_VIEWS.map((v) => v.id))('GET /widget view=%s', (view) => {
	it.each(['day', 'night'])('answers a complete %s response in every state', async (dp) => {
		for (const [state, values] of Object.entries(states)) {
			stubUpstreams(state === 'long texts' ? { commonName: 'Weißrückenspechtbeobachtung '.repeat(4) } : {});
			const { response, body } = await request({ ...values, view, dp });
			expect(response.status, state).toBe(200);
			expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
			expect(body.length, state).toBeLessThan(256 * 1024);
			const json = JSON.parse(body) as WidgetResponse;
			for (const field of Object.keys(manifest.data.responseMap)) {
				expect(typeof json[field as 'name'], `${state} ${field}`).toBe('string');
			}
			expect(json.meta).toMatchObject({ view, daypart: dp });
			expectValid(json);
		}
	});

	it('answers 200 with every upstream down', async () => {
		stubUpstreams({ down: ['inaturalist', 'open-meteo', 'photo'] });
		const { response, body } = await request({ ...full, view });
		expect(response.status).toBe(200);
		expectValid(JSON.parse(body) as WidgetResponse);
	});
});
