import { useEffect, useRef } from 'react';
import type { WidgetResponse, WidgetViewMode } from '../../../server/shared/widget';
import { CANVAS } from '../../../server/shared/widget';
import type { Frame } from './frame';

function paint(canvas: HTMLCanvasElement, frame: Frame): void {
	const context = canvas.getContext('2d');
	if (!context) return;
	const image = context.createImageData(frame.width, frame.height);
	frame.pixels.forEach((green, i) => {
		image.data[i * 4 + 1] = green;
		image.data[i * 4 + 3] = 255;
	});
	context.putImageData(image, 0, 0);
}

export function PreviewCanvas({ response, mode }: { response: WidgetResponse | null; mode: WidgetViewMode }) {
	const ref = useRef<HTMLCanvasElement>(null);
	const { width, height } = CANVAS[mode];

	useEffect(() => {
		let cancelled = false;
		if (!response) return;
		import('./frame')
			.then(({ renderFrame }) => {
				if (!cancelled && ref.current) paint(ref.current, renderFrame(response, mode));
			})
			.catch((err) => console.warn('[birdie] widget preview paint failed', err));
		return () => {
			cancelled = true;
		};
	}, [response, mode]);

	return (
		<canvas
			ref={ref}
			width={width}
			height={height}
			className="birdie-widget__screen"
			style={{ maxWidth: width }}
			role="img"
			aria-label={`Preview of the ${mode} Dashboard widget`}
		/>
	);
}
