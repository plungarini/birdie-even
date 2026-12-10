import type { WidgetViewId } from '../../../shared/widget';
import { dawnView } from './dawn';
import { lifeView } from './life';
import { todayView } from './today';
import type { WidgetView } from './types';

export const WIDGET_VIEW_REGISTRY: Record<WidgetViewId, WidgetView> = {
	today: todayView,
	life: lifeView,
	dawn: dawnView,
};
