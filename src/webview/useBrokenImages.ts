import { useCallback, useEffect, useState } from 'react';

/** Image URLs that failed to load. Forgotten when the network comes back, so they are tried again. */
export function useBrokenImages(): [ReadonlySet<string>, (url: string) => void] {
	const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
	useEffect(() => {
		if (broken.size === 0) return undefined;
		const reset = () => setBroken(new Set());
		window.addEventListener('online', reset);
		return () => window.removeEventListener('online', reset);
	}, [broken]);
	const markBroken = useCallback((url: string) => setBroken((prev) => new Set(prev).add(url)), []);
	return [broken, markBroken];
}
