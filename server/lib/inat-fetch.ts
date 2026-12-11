// iNaturalist's API guidelines ask for requests from a single IP address, and Cloudflare Workers send
// from addresses shared by every Worker (answered with HTTP 429). With a relay configured, every
// iNaturalist taxa request (names and photos) goes only through the BirdNET VPS (GET /inat in
// birdnet-server/server.py).
import { INAT_BASE } from '../shared/botd';
import type { Env } from '../types';

export interface InatRelay {
	url: string;
	apiKey: string;
}

export function inatRelay(env: Partial<Pick<Env, 'BIRDNET_SERVER_URL' | 'BIRDNET_API_KEY'>>): InatRelay | undefined {
	const url = env.BIRDNET_SERVER_URL?.trim().replace(/\/+$/, '');
	return url && env.BIRDNET_API_KEY ? { url: `${url}/inat`, apiKey: env.BIRDNET_API_KEY } : undefined;
}

/** iNaturalist taxa requests go only through a configured relay; everything else is fetched directly. */
export async function fetchViaRelay(url: string, init: RequestInit, relay?: InatRelay): Promise<Response> {
	if (!relay || !url.startsWith(`${INAT_BASE}/taxa`)) return fetch(url, init);
	return fetch(`${relay.url}${url.slice(INAT_BASE.length)}`, {
		...init,
		headers: { ...(init.headers as Record<string, string>), 'X-API-Key': relay.apiKey },
	});
}
