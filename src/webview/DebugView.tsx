import { Card } from 'even-toolkit/web';
import { useSyncExternalStore } from 'react';
import { birdieStore } from '../store';
import { LogsPanel } from './LogsView';

function useStore() {
	return useSyncExternalStore(birdieStore.subscribe, birdieStore.getState, birdieStore.getState);
}

function time(ts: number | null): string {
	return ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Never';
}

export function DebugView() {
	const { diagnostics, lastError } = useStore();
	const rows: Array<[string, string]> = [
		['Last error', lastError ?? 'None'],
		['Analyze status', diagnostics.lastAnalyzeStatus ?? 'Waiting for first capture'],
		['Capture started', time(diagnostics.lastCaptureStartedAt)],
		['Last audio packet', time(diagnostics.lastAudioPacketAt)],
		['Last flush size', diagnostics.lastFlushBytes !== null ? `${diagnostics.lastFlushBytes} B` : 'No flush yet'],
		['Capture issue', diagnostics.lastCaptureError ?? 'None'],
	];

	return (
		<div className='birdie-scroll-panel'>
			<div className='flex flex-col gap-3 pb-6'>
				<Card padding='none' className='birdie-surface-card'>
					<div className='birdie-card-body grid grid-cols-2 gap-4'>
						{rows.map(([label, value]) => (
							<div key={label} className='min-w-0'>
								<p className='birdie-section-kicker'>{label}</p>
								<p className='mt-1 break-words text-normal-body text-text'>{value}</p>
							</div>
						))}
					</div>
				</Card>
				<LogsPanel />
			</div>
		</div>
	);
}
