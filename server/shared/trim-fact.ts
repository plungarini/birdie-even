// Cuts a Wikipedia extract down to a short fun fact. Shared by the worker and the app.
const FACT_MAX_CHARS = 220;

const NOT_A_SENTENCE_END = new Set([
	'sp', 'spp', 'ssp', 'subsp', 'var', 'cf', 'aff', 'ca', 'vs', 'dr', 'mt', 'fig', 'no', 'ed', 'vol', 'jr', 'sr', 'st',
]);

function isLowercase(ch: string): boolean {
	return ch !== ch.toUpperCase() && ch === ch.toLowerCase();
}

function splitSentences(text: string): string[] {
	const out: string[] = [];
	const re = /([.!?]["'”’»)\]]*)(\s+)|([。！？]+)/g;
	let start = 0;
	let match: RegExpExecArray | null;
	while ((match = re.exec(text))) {
		const end = match.index + match[0].length;
		if (match[1] !== undefined) {
			if (match[1].startsWith('.')) {
				const token = (text.slice(start, match.index).split(/\s+/).pop() ?? '').replace(/[^\p{L}]/gu, '');
				if (token.length <= 1 || NOT_A_SENTENCE_END.has(token.toLowerCase())) continue; // "L.", "sp."
			}
			const next = text.charAt(end);
			if (next && isLowercase(next)) continue;
		}
		out.push(text.slice(start, end).trim());
		start = end;
	}
	const rest = text.slice(start).trim();
	if (rest) out.push(rest);
	return out;
}

// At most 2 sentences and about 220 characters, cut at a sentence boundary.
export function trimFact(extract: string): string {
	const text = extract
		.replace(/\s+/g, ' ')
		.replace(/\s*\(\s*\)/g, '')
		.trim();
	const sentences = splitSentences(text);
	if (sentences.length === 0) return '';
	let result = sentences[0];
	if (result.length > FACT_MAX_CHARS) {
		const cut = result.slice(0, FACT_MAX_CHARS - 1);
		const space = cut.lastIndexOf(' ');
		return `${(space > FACT_MAX_CHARS / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, '')}…`;
	}
	if (sentences[1]) {
		const joined = `${result} ${sentences[1]}`;
		if (joined.length <= FACT_MAX_CHARS) result = joined;
	}
	return result;
}
