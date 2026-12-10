import { useEffect, useRef, useState, type RefObject } from 'react';

const PITCH = 18; // distance between dot centres, px
const DOT = 5;
const PILL = 13; // pill width at rest; the gap beside it stays close to the gap between two dots

// Dots with one pill that follows the scroll position: it stretches towards the next dot in the
// first half of a swipe and lets go of the previous one in the second. Built from two round caps
// and a 1px bar so that only `transform` changes and the ends stay round.
export function PageDots({ scrollerRef, count }: { scrollerRef: RefObject<HTMLDivElement | null>; count: number }) {
	const startRef = useRef<HTMLSpanElement>(null);
	const barRef = useRef<HTMLSpanElement>(null);
	const endRef = useRef<HTMLSpanElement>(null);
	const [active, setActive] = useState(0);

	useEffect(() => {
		const el = scrollerRef.current;
		if (!el || count < 2) return undefined;
		const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
		let positions: number[] = [];
		let raf = 0;

		const measure = () => {
			const children = Array.from(el.children) as HTMLElement[];
			const max = el.scrollWidth - el.clientWidth;
			const first = children[0]?.offsetLeft ?? 0;
			positions = children.map((child) => Math.min(child.offsetLeft - first, max));
		};

		const draw = () => {
			raf = 0;
			const x = el.scrollLeft;
			const last = positions.length - 1;
			let k = 0;
			while (k < last && x >= positions[k + 1] - 1) k += 1;
			const span = k < last ? positions[k + 1] - positions[k] : 0;
			let progress = k + (span > 0 ? Math.min(1, Math.max(0, x - positions[k]) / span) : 0);
			setActive(Math.round(progress));
			if (motion.matches) progress = Math.round(progress);

			const index = Math.floor(progress);
			const part = progress - index;
			const lead = Math.min(1, part * 2);
			const trail = Math.max(0, part * 2 - 1);
			const inset = (PITCH - PILL) / 2;
			const left = (index + trail) * PITCH + inset;
			const right = (index + lead) * PITCH + inset + PILL;
			if (startRef.current) startRef.current.style.transform = `translateX(${left}px)`;
			if (endRef.current) endRef.current.style.transform = `translateX(${right - DOT}px)`;
			if (barRef.current) {
				barRef.current.style.transform = `translateX(${left + DOT / 2}px) scaleX(${right - left - DOT})`;
			}
		};

		const schedule = () => {
			if (!raf) raf = requestAnimationFrame(draw);
		};

		measure();
		draw();
		el.addEventListener('scroll', schedule, { passive: true });
		motion.addEventListener('change', schedule);
		const observer = new ResizeObserver(() => {
			measure();
			schedule();
		});
		observer.observe(el);
		return () => {
			el.removeEventListener('scroll', schedule);
			motion.removeEventListener('change', schedule);
			observer.disconnect();
			if (raf) cancelAnimationFrame(raf);
		};
	}, [scrollerRef, count]);

	if (count < 2) return null;

	function select(i: number) {
		const el = scrollerRef.current;
		const child = el?.children[i] as HTMLElement | undefined;
		const first = el?.children[0] as HTMLElement | undefined;
		if (!el || !child || !first) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		el.scrollTo({ left: child.offsetLeft - first.offsetLeft, behavior: reduce ? 'auto' : 'smooth' });
	}

	return (
		<div className='banner-dots' role='group' aria-label='Banners'>
			{Array.from({ length: count }, (_, i) => (
				<button
					key={i}
					type='button'
					className='banner-dot'
					style={{ width: PITCH }}
					aria-current={i === active}
					aria-label={`Banner ${i + 1} of ${count}`}
					onClick={() => select(i)}
				>
					<span style={{ width: DOT, height: DOT }} />
				</button>
			))}
			<span ref={startRef} className='banner-pill' style={{ width: DOT, height: DOT }} aria-hidden='true' />
			<span ref={barRef} className='banner-pill banner-pill--bar' style={{ width: 1, height: DOT }} aria-hidden='true' />
			<span ref={endRef} className='banner-pill' style={{ width: DOT, height: DOT }} aria-hidden='true' />
		</div>
	);
}
