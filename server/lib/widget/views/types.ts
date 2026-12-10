// What a view is. Adding one: a folder here, a line in registry.ts and an entry in shared/widget/catalog.ts.
import type { SlotFill, WidgetViewId } from '../../../shared/widget';
import type { WidgetContext } from '../context';

export interface ViewResult extends SlotFill {
	/** Credit of the photo shown. */
	attribution?: string | null;
	/** Upstream failed and older data is shown. */
	stale?: boolean;
}

export interface WidgetView {
	id: WidgetViewId;
	/** Texts may be too long and slots may be left out: the composer fits and blanks them. */
	compose(ctx: WidgetContext): Promise<ViewResult>;
}
