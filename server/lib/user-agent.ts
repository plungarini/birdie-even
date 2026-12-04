// Cloudflare Workers send no User-Agent by default. Wikimedia asks for one, and
// xeno-canto's bot protection answers requests without it with an HTML error page.
export const USER_AGENT = 'BirdieEven/1.0 (bird-watcher-app; mailto:app@example.com)';
