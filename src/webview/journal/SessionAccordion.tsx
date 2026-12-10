import { Card } from 'even-toolkit/web';
import { Trash2 } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import {
	deleteSession,
	getJournalIndex,
	isNewToday,
	type JournalSession,
	type JournalSessionPoints,
} from '../../journal';
import { toIntlLocale } from '../../place';
import { formatCompactNumber } from '../../points/format';
import { getBirdiePreferences, subscribePreferences } from '../../preferences';
import { BirdList, BirdRow, type BirdRowData } from '../BirdRow';
import {
	buildBirdDetailsUrl,
	copyTextWithExecCommand,
	displayCommonName,
	formatShortRelative,
} from '../utils';
import { SessionHeader } from './SessionHeader';
import type { PersonalStats } from '../../net/detail-types';

const POINT_PARTS: ReadonlyArray<[keyof JournalSessionPoints, string]> = [
	['detection', 'Detections'],
	['newSpecies', 'New species'],
	['botd', 'Bird of the day'],
	['dawn', 'Dawn chorus'],
	['streak', 'Week streak'],
];

function formatPointsBreakdown(points: JournalSessionPoints, locale: string): string {
	return POINT_PARTS.filter(([key]) => (points[key] ?? 0) > 0)
		.map(([key, label]) => `${label} +${formatCompactNumber(points[key] ?? 0, locale)}`)
		.join(' · ');
}

export function SessionAccordion({
	session,
	onCopyToast,
	onSelectSpecies,
	showCity = false,
}: {
	session: JournalSession;
	onCopyToast: (message: string) => void;
	showCity?: boolean;
	onSelectSpecies?: (
		sciName: string,
		personalStats: PersonalStats,
		birdUrl: string | null,
		fallback: { commonName: string | null; imageUrl: string | null },
	) => void;
}) {
	const [expanded, setExpanded] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const { locale } = useSyncExternalStore(subscribePreferences, getBirdiePreferences, getBirdiePreferences);

	function handleCopy(detection: BirdRowData) {
		const url = buildBirdDetailsUrl(detection);
		if (!url) {
			onCopyToast('Bird details URL unavailable');
			return;
		}
		const ok = copyTextWithExecCommand(url);
		onCopyToast(ok ? 'Copied bird details URL' : 'Copy failed');
	}

	async function handleDeleteSession() {
		if (isDeleting) return;
		if (
			!window.confirm(
				'Delete this session? Its detections are removed from your life list. Your points and stats are kept. This cannot be undone.',
			)
		)
			return;

		setIsDeleting(true);
		try {
			await deleteSession(session.id);
			onCopyToast('Session deleted');
		} catch (err) {
			console.error('[birdie] delete session failed', err);
			onCopyToast('Could not delete session');
		} finally {
			setIsDeleting(false);
		}
	}

	const index = getJournalIndex();

	function handleSelect(bird: BirdRowData) {
		const d = session.detections.find((item) => item.scientific_name === bird.scientific_name);
		if (!d || !onSelectSpecies) return;
		onSelectSpecies(
			d.scientific_name,
			{
				firstIdentifiedAt:
					index.lifeList[d.scientific_name]?.firstIdentifiedAt ?? d.firstDetectedAt,
				lastDetectedAt: d.lastDetectedAt,
				detectionCount: d.count,
			},
			buildBirdDetailsUrl(d),
			{ commonName: displayCommonName(d), imageUrl: d.image_url || null },
		);
	}

	return (
		<Card padding='none' className='birdie-surface-card overflow-hidden'>
			<button
				type='button'
				onClick={() => setExpanded((v) => !v)}
				className='birdie-card-body w-full text-left cursor-pointer'
				aria-expanded={expanded}
			>
				<SessionHeader session={session} expanded={expanded} showCity={showCity} />
			</button>
			<div
				className='grid transition-[grid-template-rows] duration-[420ms] ease-in-out'
				style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
				inert={!expanded}
			>
				<div className='overflow-hidden'>
					<div className='border-t border-border'>
						{session.points && session.points.total > 0 && (
							<p className='border-b border-border px-4 py-2 text-detail tabular-nums text-text-dim'>
								{formatPointsBreakdown(session.points, toIntlLocale(locale))}
							</p>
						)}
						{session.detections.length > 0 ?
							<BirdList>
								{session.detections.map((d) => (
									<BirdRow
										key={d.scientific_name}
										bird={d}
										timeLabel={formatShortRelative(d.lastDetectedAt)}
										isBotd={d.botd === true}
										isNew={isNewToday(
											index.lifeList[d.scientific_name]?.firstIdentifiedAt ?? d.firstDetectedAt,
										)}
										onCopyUrl={handleCopy}
										onTap={onSelectSpecies ? handleSelect : undefined}
									/>
								))}
							</BirdList>
						:	<p className='px-4 py-3 text-detail text-text-dim'>
								No birds detected in this session.
							</p>
						}
						<div className='border-t border-border p-3'>
							<button
								type='button'
								onClick={handleDeleteSession}
								disabled={isDeleting}
								data-variant='danger'
								className='birdie-quiet-button flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 text-detail font-medium disabled:cursor-default disabled:opacity-50'
							>
								<Trash2 size={16} aria-hidden='true' />
								{isDeleting ? 'Deleting…' : 'Delete session'}
							</button>
						</div>
					</div>
				</div>
			</div>
		</Card>
	);
}
