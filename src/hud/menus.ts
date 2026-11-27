// menus.ts - Native contextual menus (tap, then long press) per HUD layout.
// Order: page-specific actions first, then Close last (the OS does not add a close row).
// Birdie has no glasses pages, so there are no page items. A menu only changes on
// page rebuild, so every layout carries its own menu.

import { MenuContainerProperty, MenuItemProperty } from '@evenrealities/even_hub_sdk';

export const MENU_ID = {
	startListening: 1,
	stopListening: 2,
	retry: 3,
	close: 99,
} as const;

const item = (itemName: string, itemID: number) => new MenuItemProperty({ itemName, itemID });
const menu = (...items: MenuItemProperty[]) => new MenuContainerProperty({ menuItems: [...items, item('Close', MENU_ID.close)] });

export const homeMenu = () => menu(item('Start listening', MENU_ID.startListening));
export const errorMenu = () => menu(item('Retry', MENU_ID.retry));
export const listeningMenu = () => menu(item('Stop listening', MENU_ID.stopListening));
