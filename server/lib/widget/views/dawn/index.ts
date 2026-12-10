import type { WidgetView } from '../types';
import { composeDawn } from './compose';

export const dawnView: WidgetView = { id: 'dawn', compose: composeDawn };
