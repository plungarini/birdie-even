import { useEffect, useRef, useState } from 'react';
import { subscribePointEvents, type PointEvent, type PointEventReason } from '../points';

const TOAST_MS = 2200;
const COALESCE_MS = 700;
const MAX_TOASTS = 3;

const REASON_LABEL: Record<PointEventReason, string | null> = {
	detection: null,
	'new-species': 'New species',
	botd: 'Bird of the day',
	dawn: 'Dawn chorus',
	'week-streak': 'Weekly streak',
};

interface Toast {
	id: string;
	points: number;
	label: string;
	reason: PointEventReason;
	createdAt: number;
	leaving: boolean;
}

// Fixed, non-interactive toasts for point events. Mounted once in the app layout.
export function PointsOverlay() {
	const [toasts, setToasts] = useState<Toast[]>([]);
	const listRef = useRef<Toast[]>([]);
	const timers = useRef(new Map<string, ReturnType<typeof setTimeout>[]>());

	useEffect(() => {
		const map = timers.current;
		const clear = (id: string) => {
			for (const t of map.get(id) ?? []) clearTimeout(t);
			map.delete(id);
		};
		const schedule = (id: string) => {
			clear(id);
			const fade = setTimeout(() => {
				listRef.current = listRef.current.map((t) => (t.id === id ? { ...t, leaving: true } : t));
				setToasts(listRef.current);
			}, TOAST_MS - 250);
			const remove = setTimeout(() => {
				map.delete(id);
				listRef.current = listRef.current.filter((t) => t.id !== id);
				setToasts(listRef.current);
			}, TOAST_MS);
			map.set(id, [fade, remove]);
		};

		const unsubscribe = subscribePointEvents((event: PointEvent) => {
			if (!event.points) return;
			const now = Date.now();
			const list = listRef.current;
			const same = list.find(
				(t) => t.label === event.label && t.reason === event.reason && !t.leaving && now - t.createdAt < COALESCE_MS,
			);
			let next: Toast[];
			let id: string;
			if (same) {
				id = same.id;
				next = list.map((t) => (t.id === same.id ? { ...t, points: t.points + event.points } : t));
			} else {
				id = event.id;
				next = [
					...list,
					{ id, points: event.points, label: event.label, reason: event.reason, createdAt: now, leaving: false },
				];
				for (const dropped of next.slice(0, Math.max(0, next.length - MAX_TOASTS))) clear(dropped.id);
				next = next.slice(-MAX_TOASTS);
			}
			listRef.current = next;
			setToasts(next);
			schedule(id);
		});

		return () => {
			unsubscribe();
			for (const id of Array.from(map.keys())) clear(id);
			listRef.current = [];
			setToasts([]);
		};
	}, []);

	return (
		<div
			aria-live='polite'
			className='pointer-events-none fixed left-0 right-0 top-[4.25rem] z-40 flex flex-col items-center gap-1.5 px-4'
		>
			{toasts.map((t) => {
				const reason = REASON_LABEL[t.reason];
				return (
					<div
						key={t.id}
						className={`birdie-points-toast flex max-w-full items-center gap-2 rounded-[6px] bg-accent px-3 py-2 text-text-highlight ${
							t.leaving ? 'birdie-points-toast--leaving' : ''
						}`}
					>
						<span className='text-normal-title font-medium tabular-nums'>+{t.points}</span>
						<span className='min-w-0 truncate text-normal-body'>{t.label}</span>
						{reason ?
							<span className='flex-none text-detail opacity-70'>{reason}</span>
						:	null}
					</div>
				);
			})}
		</div>
	);
}
