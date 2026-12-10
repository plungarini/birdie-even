import { DurableObject } from 'cloudflare:workers';
import type { RecipientState } from '../lib/notify/due';
import type { Recipient } from '../lib/notify/store';
import type { Env } from '../types';

const RETENTION_MS = 60 * 86_400_000;
const PURGE_EVERY_MS = 3_600_000;
const MAX_ACKED = 8;

/** Notification recipients, opted in only: the choices, the zone, the ~50 km cell and the life figures. */
export class Recipients extends DurableObject<Env> {
	private purgedAt = 0;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		ctx.storage.sql.exec(
			'CREATE TABLE IF NOT EXISTS recipients (rid TEXT PRIMARY KEY, nf TEXT, life TEXT, tz TEXT, cell TEXT, lang TEXT, acked TEXT, seen INTEGER)',
		);
	}

	save(rid: string, state: RecipientState): void {
		const now = Date.now();
		this.ctx.storage.sql.exec(
			`INSERT INTO recipients (rid, nf, life, tz, cell, lang, acked, seen) VALUES (?, ?, ?, ?, ?, ?, '', ?)
			 ON CONFLICT (rid) DO UPDATE SET nf = excluded.nf, life = excluded.life, tz = excluded.tz, cell = excluded.cell,
			 lang = excluded.lang, seen = excluded.seen`,
			rid,
			state.nf,
			state.life,
			state.tz,
			state.cell,
			state.lang,
			now,
		);
		this.purge(now);
	}

	remove(rid: string): void {
		this.ctx.storage.sql.exec('DELETE FROM recipients WHERE rid = ?', rid);
	}

	/** The recipient with the ids the app just acknowledged merged in; null if unknown (never opted in). */
	take(rid: string, received: string[]): Recipient | null {
		const [row] = this.ctx.storage.sql
			.exec<Record<string, SqlStorageValue>>(
				'SELECT nf, life, tz, cell, lang, acked FROM recipients WHERE rid = ?',
				rid,
			)
			.toArray();
		if (!row) return null;
		const text = (value: unknown): string => (typeof value === 'string' ? value : '');
		const acked = [...new Set([...text(row.acked).split(',').filter(Boolean), ...received])].slice(-MAX_ACKED);
		if (received.length)
			this.ctx.storage.sql.exec('UPDATE recipients SET acked = ? WHERE rid = ?', acked.join(','), rid);
		return {
			nf: text(row.nf),
			life: text(row.life),
			tz: text(row.tz),
			cell: text(row.cell),
			lang: text(row.lang),
			acked,
		};
	}

	private purge(now: number): void {
		if (now - this.purgedAt < PURGE_EVERY_MS) return;
		this.purgedAt = now;
		this.ctx.storage.sql.exec('DELETE FROM recipients WHERE seen < ?', now - RETENTION_MS);
	}
}
