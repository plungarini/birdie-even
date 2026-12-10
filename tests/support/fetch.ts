// Stand-in for upstream `fetch`: the first route whose pattern is in the URL answers.
import { vi } from 'vitest';

export interface FetchRoute {
	match: string | RegExp;
	reply: (url: URL, init?: RequestInit) => Response;
}

export function stubFetch(routes: FetchRoute[]) {
	const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : input);
		const route = routes.find(({ match }) =>
			typeof match === 'string' ? url.href.includes(match) : match.test(url.href),
		);
		if (!route) throw new Error(`unstubbed fetch: ${url.href}`);
		return route.reply(url, init);
	});
	vi.stubGlobal('fetch', mock);
	return mock;
}
