import { Badge, Card } from 'even-toolkit/web';
import type { BirdDetail, IucnStatus } from '../../net/detail-types';

// Severity colors aligned with the server's IUCN_SEVERITY_ORDER (LC, NT, VU, EN, CR, EW, EX, DD).
const SCALE_COLORS = [
	'bg-text-dim', // LC
	'bg-text-dim', // NT
	'bg-accent-warning', // VU
	'bg-negative', // EN
	'bg-negative', // CR
	'bg-negative', // EW
	'bg-text', // EX
	'bg-text-muted', // DD
];

const SCALE_LABELS: IucnStatus[] = ['LC', 'NT', 'VU', 'EN', 'CR', 'EW', 'EX'];

export function ConservationSection({ detail }: { detail: BirdDetail }) {
	const c = detail.conservation;
	const hasAny =
		c.iucnStatus !== null ||
		c.native === true ||
		c.introduced === true ||
		c.endemic === true;
	if (!hasAny) return null;

	const info = c.iucnInfo;

	return (
		<Card padding='none' className='birdie-surface-card'>
			<div className='birdie-card-body'>
				<p className='birdie-section-kicker mb-2'>Conservation</p>

				{info && (
					<div className='flex flex-col gap-3'>
						<div className='flex items-baseline gap-2'>
							<span
								className={`inline-block h-3 w-3 rounded-full ${SCALE_COLORS[info.severityIndex] ?? 'bg-text-muted'}`}
								aria-hidden
							/>
							<p className='text-normal-title text-text'>{info.label}</p>
							<span className='text-detail text-text-dim'>· {info.code}</span>
						</div>

						<div>
							<p className='birdie-section-kicker mb-1'>IUCN Red List scale</p>
							<div className='flex items-center gap-1'>
								{SCALE_LABELS.map((code, i) => {
									const isActive = i === info.severityIndex;
									const baseColor = SCALE_COLORS[i];
									return (
										<div key={code} className='flex flex-1 flex-col items-center gap-1'>
											<div
												className={`h-2 w-full rounded-full ${isActive ? baseColor : 'bg-surface-lighter'}`}
											/>
											<span
												className={`text-[0.7rem] leading-none ${isActive ? 'font-semibold text-text' : 'text-text-dim'}`}
											>
												{code}
											</span>
										</div>
									);
								})}
							</div>
						</div>

						{info.blurb && (
							<p className='text-normal-body text-text-dim'>{info.blurb}</p>
						)}
					</div>
				)}

				{!info && c.iucnStatus && (
					<div className='flex items-baseline gap-2'>
						<span
							className='inline-block h-3 w-3 rounded-full bg-text-muted'
							aria-hidden
						/>
						<p className='text-normal-title text-text'>IUCN: {c.iucnStatus}</p>
					</div>
				)}

				{(c.native === true ||
					c.introduced === true ||
					c.endemic === true ||
					c.threatened === true) && (
					<div className='mt-3 flex flex-wrap gap-2'>
						{c.native === true && (
							<Badge variant='neutral' className='birdie-chip'>
								Native here
							</Badge>
						)}
						{c.introduced === true && (
							<Badge variant='neutral' className='birdie-chip'>
								Introduced here
							</Badge>
						)}
						{c.endemic === true && (
							<Badge variant='neutral' className='birdie-chip'>
								Endemic here
							</Badge>
						)}
						{c.threatened === true && (
							<Badge variant='negative' className='birdie-chip'>
								Threatened
							</Badge>
						)}
					</div>
				)}
			</div>
		</Card>
	);
}
