import { useEffect, useState, type CSSProperties } from 'react';

const DURATION_MS = 850;
const COUNT = 14;
const COLORS = ['#f5a300', '#ffcc33', '#6d28d9', '#1f6fd6', '#2f9e44'];
const STAR = 'M0-4 1.2-1.2 4 0 1.2 1.2 0 4-1.2 1.2-4 0-1.2-1.2Z';

/** One-shot particle burst. Remount (new `key`) to fire again; removes itself when done. */
export function PointsBurst({ seed }: { seed: number }) {
	const [done, setDone] = useState(false);

	useEffect(() => {
		const timer = window.setTimeout(() => setDone(true), DURATION_MS + 50);
		return () => window.clearTimeout(timer);
	}, []);

	if (done || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;

	return (
		<svg className='points-burst' viewBox='-60 -50 120 100' aria-hidden='true'>
			{Array.from({ length: COUNT }, (_, i) => {
				const angle = ((i + (seed % 5) * 0.2) / COUNT) * Math.PI * 2;
				const reach = 28 + ((i * 7 + seed * 3) % 5) * 5;
				const style = {
					'--dx': `${Math.cos(angle) * reach * 1.15}px`,
					'--dy': `${Math.sin(angle) * reach * 0.85}px`,
					fill: COLORS[(i + seed) % COLORS.length],
				} as CSSProperties;
				return (
					<g key={i} className='points-burst__particle' style={style}>
						{i % 2 === 0 ? <path d={STAR} /> : <circle r='2.2' />}
					</g>
				);
			})}
		</svg>
	);
}
