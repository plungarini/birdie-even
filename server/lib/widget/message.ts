// Screens for when a view has nothing to show. Always a normal response: an error status would leave the
// widget on "Loading..." for good. Just centred lines under the shared header; no bird, no side column.
import type { WidgetContext } from './context';
import type { ViewResult } from './views/types';

const screen = (...mid: [title: string, hint: string]): ViewResult => ({ text: {}, images: {}, mid });

export const noLocation = (_ctx: WidgetContext): ViewResult => screen('No location yet', 'Open Birdie');

export const noLife = (_ctx: WidgetContext): ViewResult => screen('No life list yet', 'Open Birdie');

export const noData = (_ctx: WidgetContext): ViewResult => screen('No data right now', 'Trying again soon');
