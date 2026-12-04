const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' ' };

// iNaturalist summaries carry inline markup; the app renders descriptions as plain text.
export function stripHtml(value: string): string {
	return value
		.replace(/<[^>]*>/g, '')
		.replace(/&(amp|lt|gt|quot|apos|#39|nbsp);/g, (_, name: string) => ENTITIES[name])
		.trim();
}
