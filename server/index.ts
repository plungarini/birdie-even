import { Hono } from 'hono';
import { registerAnalyzeRoute } from './routes/analyze';
import { registerBirdDetailRoute } from './routes/bird-detail';
import { registerBirdImageRoute } from './routes/bird-image';
import { registerBirdOfTheDayRoute } from './routes/bird-of-the-day';
import { registerEnrichRoute } from './routes/enrich';
import { registerNotificationsRoute } from './routes/notifications';
import { registerReverseGeocodeRoute } from './routes/reverse-geocode';
import { registerWidgetRoute } from './routes/widget';
import { xcProxy } from './routes/xc-proxy';
import type { Env } from './types';

const app = new Hono<{ Bindings: Env }>();

registerAnalyzeRoute(app);
registerEnrichRoute(app);
registerBirdDetailRoute(app);
registerBirdImageRoute(app);
registerBirdOfTheDayRoute(app);
registerReverseGeocodeRoute(app);
registerWidgetRoute(app);
registerNotificationsRoute(app);
app.route('/xc', xcProxy);

export { Recipients } from './objects/recipients';
export default app;
