// One upstream JSON request, with the Worker's User-Agent and a timeout. Throws with `status` set.
import type { Env } from '../types';
import { fetchViaRelay, inatRelay } from './inat-fetch';
import { upstreamSignal } from './upstream';
import { userAgent } from './user-agent';

export type ContactEnv = Pick<Env, 'BIRDIE_CONTACT'> & Partial<Pick<Env, 'BIRDNET_SERVER_URL' | 'BIRDNET_API_KEY'>>;

export async function fetchJson<T>(url: string, env: ContactEnv): Promise<T> {
	const init = {
		headers: { 'User-Agent': userAgent(env.BIRDIE_CONTACT), Accept: 'application/json' },
		signal: upstreamSignal(),
	};
	const res = await fetchViaRelay(url, init, inatRelay(env));
	if (!res.ok) throw Object.assign(new Error(`${res.status} ${url}`), { status: res.status });
	return (await res.json()) as T;
}
