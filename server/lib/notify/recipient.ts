import { parseNotify } from '../../shared/widget';
import type { Env } from '../../types';
import type { RecipientState } from './due';
import type { RecipientStore } from './store';

/** The opaque id the Even app sends: letters, digits, `_` and `-`. Anything else is not stored. */
export const RECIPIENT_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

export const recipients = (env: Env): RecipientStore | null =>
	env.RECIPIENTS ? env.RECIPIENTS.get(env.RECIPIENTS.idFromName('all') as never) : null;

/** From the widget request: stores the opted-in phone's choices, or forgets a phone that opted out. */
export async function rememberRecipient(
	env: Env,
	rid: string | undefined,
	query: Record<string, string>,
): Promise<void> {
	const store = recipients(env);
	if (!store || !rid || !RECIPIENT_PATTERN.test(rid) || query.nf === undefined) return;
	try {
		if (!parseNotify(query.nf).on) return await store.remove(rid);
		const state: RecipientState = {
			nf: query.nf.slice(0, 32),
			life: (query.life ?? '').slice(0, 400),
			tz: (query.tz ?? 'UTC').slice(0, 64),
			cell: (query.cell ?? '').slice(0, 24),
			lang: (query.lang ?? 'en').slice(0, 8),
		};
		await store.save(rid, state);
	} catch (err) {
		console.warn('[birdie-proxy] recipient save failed', err instanceof Error ? err.message : err);
	}
}
