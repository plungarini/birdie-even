// Cloudflare Workers send no User-Agent by default. Wikimedia asks for one with a way to reach
// the operator, and xeno-canto's bot protection answers requests without it with an HTML error page.
// The contact comes from the BIRDIE_CONTACT secret, so that no address lives in the repo.
export function userAgent(contact?: string): string {
	const mailto = contact?.trim() ? `; mailto:${contact.trim()}` : '';
	return `BirdieEven/1.0 (bird-watcher-app${mailto})`;
}
