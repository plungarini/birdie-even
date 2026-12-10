export type PointEventReason = 'detection' | 'new-species' | 'botd' | 'dawn' | 'week-streak';

export interface PointEvent {
	id: string;
	points: number;
	reason: PointEventReason;
	/** Species common name or short text. */
	label: string;
	at: number;
}

type PointEventListener = (event: PointEvent) => void;
type Listener = () => void;

const eventListeners = new Set<PointEventListener>();
const pointsListeners = new Set<Listener>();
let eventSeq = 0;
let persistedPoints = 0;
let draftPoints = 0;

export function subscribePointEvents(listener: PointEventListener): () => void {
	eventListeners.add(listener);
	return () => eventListeners.delete(listener);
}

export function emitPointEvent(input: Omit<PointEvent, 'id' | 'at'> & { at?: number }): PointEvent {
	eventSeq += 1;
	const at = input.at ?? Date.now();
	const event: PointEvent = { id: `pe_${at.toString(36)}_${eventSeq}`, ...input, at };
	for (const l of eventListeners) {
		try {
			l(event);
		} catch (err) {
			console.warn('[birdie] point event listener failed', err);
		}
	}
	return event;
}

function notifyPoints(): void {
	for (const l of pointsListeners) l();
}

/** Persisted stats.points + points earned in the current uncommitted draft session. */
export function getLivePoints(): number {
	return persistedPoints + draftPoints;
}

export function subscribePoints(listener: Listener): () => void {
	pointsListeners.add(listener);
	return () => pointsListeners.delete(listener);
}

/** Called by the journal repository whenever the persisted total changes. */
export function setPersistedPoints(points: number, releaseDraft = 0): void {
	if (points === persistedPoints && releaseDraft === 0) return;
	persistedPoints = points;
	draftPoints = Math.max(0, draftPoints - releaseDraft);
	notifyPoints();
}

/** Called by the recorder when live points are earned in the draft. */
export function addDraftPoints(points: number): void {
	if (points === 0) return;
	draftPoints += points;
	notifyPoints();
}

export function getDraftPoints(): number {
	return draftPoints;
}

/** Drops points of a draft that was discarded without being committed. */
export function releaseDraftPoints(points: number): void {
	if (points === 0) return;
	draftPoints = Math.max(0, draftPoints - points);
	notifyPoints();
}
