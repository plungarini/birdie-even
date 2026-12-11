import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router';
import { BannerSlot } from './shared/BannerSlot';
import { PageDots } from './shared/PageDots';
import { useStayAtStart } from './shared/useStayAtStart';
import { BANNERS, FIRST_IDS } from './registry';
import type { OpenBirdHandler } from './types';
import { useBannerContext, useBannerState } from './shared/useBanner';
import './shared/flow.css';
import './shared/banners.css';
import './shared/page-dots.css';
import './weather/weather.css';
import './milestone/milestone.css';

export type { OpenBirdHandler };

/** Time between automatic turns. Long on purpose: a nudge, not a slideshow. */
const AUTO_MS = 20_000;

/** Turns to the next card every AUTO_MS, smoothly. Stops for a touch, a hidden page and reduced motion. */
function useAutoAdvance(scrollerRef: React.RefObject<HTMLDivElement | null>, count: number) {
	useEffect(() => {
		const el = scrollerRef.current;
		if (!el || count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
		let touched = false;
		const touch = () => (touched = true);
		el.addEventListener('pointerdown', touch, { passive: true });
		el.addEventListener('wheel', touch, { passive: true });
		const timer = setInterval(() => {
			// A touch in the last interval skips one turn, so it never fights a hand.
			if (touched || document.hidden) {
				touched = false;
				return;
			}
			const children = Array.from(el.children) as HTMLElement[];
			const first = children[0]?.offsetLeft ?? 0;
			const here = children.findIndex((child) => child.offsetLeft - first >= el.scrollLeft - 1);
			const next = children[(Math.max(here, 0) + 1) % children.length];
			if (next) el.scrollTo({ left: next.offsetLeft - first, behavior: 'smooth' });
		}, AUTO_MS);
		return () => {
			clearInterval(timer);
			el.removeEventListener('pointerdown', touch);
			el.removeEventListener('wheel', touch);
		};
	}, [scrollerRef, count]);
}

export function BannerCarousel({ onOpenBird }: { onOpenBird: OpenBirdHandler }) {
	const navigate = useNavigate();
	const ctx = useBannerContext();
	const actions = useMemo(() => ({ navigate, openBird: onOpenBird }), [navigate, onOpenBird]);
	// BANNERS never changes, so the hooks run in the same order on every render.
	const slots = BANNERS.map((module) => ({ module, state: useBannerState(module, ctx) }));
	const shown = slots.flatMap(({ module, state }) => (state.status === 'hidden' ? [] : [{ module, state }]));
	// Priority cards active on the very first render jump to the front (after 'first' ones). Decided
	// once, so a card appearing while the user looks never yanks the carousel; it keeps its own slot.
	const frontIds = useRef<Set<string> | null>(null);
	frontIds.current ??= new Set(shown.filter(({ module }) => module.priority).map(({ module }) => module.id));
	const rank = (id: string, priority: boolean | undefined) =>
		FIRST_IDS.has(id) ? 0 : priority && frontIds.current?.has(id) ? 1 : 2;
	const visible = shown
		.slice()
		.sort((a, b) => rank(a.module.id, a.module.priority) - rank(b.module.id, b.module.priority));
	const scrollerRef = useRef<HTMLDivElement>(null);
	const count = visible.length;
	useAutoAdvance(scrollerRef, count);
	const onScroll = useStayAtStart(scrollerRef, visible.map(({ module }) => module.id).join());

	if (count === 0) return null;

	return (
		<section aria-label="Highlights">
			<div
				ref={scrollerRef}
				onScroll={onScroll}
				className="birdie-carousel -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-0.5"
			>
				{visible.map(({ module, state }) => (
					<BannerSlot key={module.id} module={module} state={state} ctx={ctx} actions={actions} single={count === 1} />
				))}
			</div>
			<PageDots scrollerRef={scrollerRef} count={count} />
		</section>
	);
}
