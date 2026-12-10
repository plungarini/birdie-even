export interface BotdRef {
	/** Local day key 'YYYY-MM-DD'. */
	day: string;
	scientificName: string;
}

type BotdProvider = () => BotdRef | null;

let provider: BotdProvider = () => null;

/** The banner module supplies the cached bird of the day through this. */
export function setBotdProvider(fn: BotdProvider): void {
	provider = fn;
}

export function getBotd(): BotdRef | null {
	try {
		return provider();
	} catch (err) {
		console.warn('[birdie] botd provider failed', err);
		return null;
	}
}
