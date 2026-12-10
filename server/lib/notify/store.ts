import type { RecipientState } from './due';

export interface Recipient extends RecipientState {
	/** The last events the Even app acknowledged, oldest first. */
	acked: string[];
}

/** What the Worker uses of the Recipients Durable Object (server/objects/recipients.ts) through its binding. */
export interface RecipientStore {
	save(rid: string, state: RecipientState): Promise<void>;
	remove(rid: string): Promise<void>;
	take(rid: string, received: string[]): Promise<Recipient | null>;
}

export interface RecipientsBinding {
	idFromName(name: string): unknown;
	get(id: never): RecipientStore;
}
