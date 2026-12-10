import type { WidgetView } from '../types';
import { composeToday } from './compose';

export const todayView: WidgetView = { id: 'today', compose: composeToday };
