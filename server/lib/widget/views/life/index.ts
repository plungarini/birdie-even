import type { WidgetView } from '../types';
import { composeLife } from './compose';

export const lifeView: WidgetView = { id: 'life', compose: composeLife };
