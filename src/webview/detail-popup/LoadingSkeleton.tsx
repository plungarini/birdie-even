// Shown only on a cold load, under the header built from what the card already knew.
export function LoadingSkeleton() {
	return (
		<div className='flex flex-col gap-3'>
			<div className='birdie-skeleton bg-surface h-28 w-full' />
			<div className='birdie-skeleton bg-surface h-20 w-full' />
			<div className='birdie-skeleton bg-surface h-40 w-full' />
		</div>
	);
}
