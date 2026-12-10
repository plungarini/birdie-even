// One upstream JSON request, with the Worker's User-Agent and a timeout. Throws with `status` set.
import type { Env } from '../../../types';
import { upstreamSignal } from '../../upstream';
import { userAgent } from '../../user-agent';

export type ContactEnv = Pick<Env, 'BIRDIE_CONTACT'>;

export async function fetchJson<T>(url: string, env: ContactEnv): Promise<T> {
	const res = await fetch(url, {
		headers: { 'User-Agent': userAgent(env.BIRDIE_CONTACT), Accept: 'application/json' },
		signal: upstreamSignal(),
	});
	if (!res.ok) throw Object.assign(new Error(`${res.status} ${url}`), { status: res.status });
	return (await res.json()) as T;
}
