import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { recordingAudioUrl } from '../../net/audio-url';
import type { BirdDetail } from '../../net/detail-types';

type Recording = BirdDetail['recordings'][number];

interface RecordingCardProps {
	r: Recording;
	playingId: string | null;
	onPlayingChange: (id: string | null) => void;
	onPlayNext?: () => void;
}

function formatDuration(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function capitalizeType(t: string): string {
	return t
		.split(' ')
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join(' ');
}

export function RecordingCard({
	r,
	playingId,
	onPlayingChange,
	onPlayNext,
}: RecordingCardProps) {
	const audioRef = useRef<HTMLAudioElement>(null);
	const prevPlayingIdRef = useRef(playingId);
	const [isPlaying, setIsPlaying] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(r.lengthSeconds ?? 0);

	const [failed, setFailed] = useState(false);

	const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
	const src = recordingAudioUrl(r.id);

	const fail = (reason: string) => {
		const audio = audioRef.current;
		console.warn(
			`[birdie] recording ${r.id} could not play: ${reason}`,
			{
				src,
				mediaError: audio?.error?.code ?? null,
				mediaMessage: audio?.error?.message ?? null,
				networkState: audio?.networkState ?? null,
			},
		);
		audio?.pause();
		setIsPlaying(false);
		setFailed(true);
		if (playingId === r.id) onPlayingChange(null);
	};

	const play = (audio: HTMLAudioElement) => {
		setFailed(false);
		// A failed element keeps its error until reloaded, so a retry needs load().
		if (audio.error) audio.load();
		audio.play().catch((err: unknown) => {
			const name = err instanceof Error ? err.name : '';
			// Interrupted by pause() (another recording took over): not a failure.
			if (name === 'AbortError') return;
			// Auto-advance can be refused without a tap; the next tap works.
			if (name === 'NotAllowedError') {
				console.warn(`[birdie] recording ${r.id} needs a tap to play`);
				onPlayingChange(null);
				return;
			}
			fail(err instanceof Error ? `${err.name}: ${err.message}` : String(err));
		});
	};

	useEffect(() => {
		const audio = audioRef.current;
		if (!audio) return;

		if (prevPlayingIdRef.current !== playingId) {
			prevPlayingIdRef.current = playingId;
			if (playingId === r.id && audio.paused) {
				play(audio);
			}
		}

		if (playingId !== r.id && !audio.paused) {
			audio.pause();
		}
	}, [playingId, r.id]);

	const toggle = () => {
		const audio = audioRef.current;
		if (!audio) return;
		if (isPlaying) {
			audio.pause();
			onPlayingChange(null);
		} else {
			onPlayingChange(r.id);
			play(audio);
		}
	};

	const seek = (e: React.MouseEvent<HTMLDivElement>) => {
		const audio = audioRef.current;
		if (!audio || !duration) return;
		const rect = e.currentTarget.getBoundingClientRect();
		const ratio = Math.max(
			0,
			Math.min(1, (e.clientX - rect.left) / rect.width),
		);
		audio.currentTime = ratio * duration;
	};

	const primaryType = r.types[0] ? capitalizeType(r.types[0]) : 'Recording';

	return (
		<div className='border-b border-border px-3 py-2.5 last:border-b-0'>
			<div className='flex items-center gap-1.5 text-sm'>
				<span className='font-medium text-text'>{primaryType}</span>
				<span className='text-text-dim'>·</span>
				<span className='truncate text-text-dim'>
					{r.recordist || 'Unknown'}
				</span>
			</div>

			<div className='mt-0.5 text-xs text-text-dim'>
				{r.country && <span>{r.country}</span>}
				{r.date && <span>· {r.date}</span>}
			</div>

			<div className='mt-1.5 flex items-center gap-2'>
				<button
					type='button'
					onClick={toggle}
					aria-label={isPlaying ? 'Pause' : 'Play'}
					className='flex shrink-0 items-center justify-center rounded-full bg-accent p-1.5 text-text-highlight transition-transform hover:scale-105 active:scale-95'
				>
					{isPlaying ?
						<Pause size={14} />
					:	<Play size={14} className='ml-0.5' />}
				</button>

				<div
					className='relative flex h-4 flex-1 cursor-pointer items-center'
					onClick={seek}
				>
					<div className='h-1.5 w-full overflow-hidden rounded-full bg-surface-lighter'>
						<div
							className='h-full rounded-full bg-accent'
							style={{ width: `${progress}%` }}
						/>
					</div>
					{(isPlaying || progress > 0) && (
						<div
							className='absolute top-1/2 size-3 -translate-y-1/2 rounded-full bg-accent'
							style={{ left: `calc(${progress}% - 6px)` }}
						/>
					)}
				</div>

				<span className='shrink-0 text-[0.6rem] tabular-nums text-text-dim'>
					{formatDuration(currentTime)}/{formatDuration(duration)}
				</span>
			</div>

			{failed && (
				<p role='status' className='mt-1 text-xs text-text-dim'>
					Couldn't play this recording. Tap play to retry.
				</p>
			)}

			<audio
				ref={audioRef}
				src={src}
				preload='none'
				className='hidden'
				onError={() => fail('media element error')}
				onPlay={() => setIsPlaying(true)}
				onPause={() => setIsPlaying(false)}
				onEnded={() => {
					setIsPlaying(false);
					setCurrentTime(0);
					if (onPlayNext) onPlayNext();
					else onPlayingChange(null);
				}}
				onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
				onLoadedMetadata={(e) => {
					const d = e.currentTarget.duration;
					if (isFinite(d) && d > 0) setDuration(d);
				}}
			>
				Your browser does not support audio.
			</audio>
		</div>
	);
}