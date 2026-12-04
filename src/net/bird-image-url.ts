import { config } from '../config';

const LEGACY = /^https:\/\/birdnet\.cornell\.edu\/api2\/bird\/([^/?]+)\.webp$/;
const CURRENT = /^https:\/\/birdnet\.cornell\.edu\/taxonomy\/api\/image\/([^/?]+)/;

// Journal entries saved by earlier builds hold a URL that always returned 404.
export function repairBirdImageUrl(url: string): string {
	return url?.replace(LEGACY, 'https://birdnet.cornell.edu/taxonomy/api/image/$1?size=medium');
}

// For fetch() callers: the upstream sends no CORS headers, so go through the worker.
export function fetchableBirdImageUrl(url: string): string {
	const name = CURRENT.exec(repairBirdImageUrl(url))?.[1];
	if (!name) return url;
	const base = config.useLocalAnalyzeProxy ? '' : config.workerUrl;
	return `${base}/bird-image/${name}`;
}
