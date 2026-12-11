import { useLayoutEffect, useRef, type RefObject, type UIEvent } from 'react';

// A slide may appear after the first paint, before the one in view. Scroll snapping can then keep the
// old card in view and leave the new first one off screen: while the user is at the start, stay there.
export function useStayAtStart(scrollerRef: RefObject<HTMLDivElement | null>, slides: string) {
	const atStart = useRef(true);
	useLayoutEffect(() => {
		const el = scrollerRef.current;
		if (el && atStart.current) el.scrollLeft = 0;
	}, [scrollerRef, slides]);
	return (event: UIEvent<HTMLDivElement>) => {
		atStart.current = event.currentTarget.scrollLeft < 1;
	};
}
