import { AppShell, NavHeader, allIcons } from 'even-toolkit/web';
import React from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router';
import { useDebugMode } from './useDebugMode';
import { DebugView } from './webview/DebugView';
import { HomeView } from './webview/HomeView';
import { PointsOverlay } from './webview/PointsOverlay';
import { JournalView } from './webview/journal/JournalView';
import { SettingsView } from './webview/SettingsView';

type SvgIcon = React.FC<React.SVGProps<SVGSVGElement>>;

const IcHome = allIcons['menu-home'] as SvgIcon;
const IcHomeActive = allIcons['menu-home-highlighted'] as SvgIcon;
const IcGear = allIcons['menu-gear'] as SvgIcon;
const IcGearActive = allIcons['menu-gear-highlighted'] as SvgIcon;
const IcFeatStudy = allIcons['feat-study'];
const IcChecklist = allIcons['edit-checklist'] as SvgIcon;

const PAGE_TITLES: Record<string, string> = {
	'/': 'Home',
	'/journal': 'Journal',
	'/debug': 'Debug',
	'/settings': 'Settings',
};

interface TabDef {
	path: string;
	Icon: SvgIcon;
	IconActive: SvgIcon;
}

const DEBUG_TAB: TabDef = { path: '/debug', Icon: IcChecklist, IconActive: IcChecklist };

const TABS: TabDef[] = [
	{ path: '/', Icon: IcHome, IconActive: IcHomeActive },
	{
		path: '/journal',
		Icon: (props) => (
			<IcFeatStudy {...props} style={{ ...props.style, opacity: 0.55 }} />
		),
		IconActive: IcFeatStudy,
	},
	{ path: '/settings', Icon: IcGear, IconActive: IcGearActive },
];

function BottomNav({ tabs }: { tabs: TabDef[] }) {
	const location = useLocation();
	const navigate = useNavigate();
	const active = location.pathname;

	return (
		<nav className='flex items-stretch border-t border-border bg-surface px-2 pt-1 pb-[max(env(safe-area-inset-bottom),0.5rem)]'>
			{tabs.map((tab) => {
				const isActive = active === tab.path;
				const TabIcon = isActive ? tab.IconActive : tab.Icon;
				return (
					<button
						key={tab.path}
						type='button'
						onClick={() => navigate(tab.path, { replace: true })}
						className={[
							'flex-1 flex flex-col items-center justify-center gap-1 py-2 cursor-pointer transition-colors',
							isActive ? 'text-accent' : 'text-text-dim hover:text-text',
						].join(' ')}
						aria-current={isActive ? 'page' : undefined}
						aria-label={PAGE_TITLES[tab.path]}
					>
						<TabIcon width={35} height={35} />
					</button>
				);
			})}
		</nav>
	);
}

function Layout() {
	const location = useLocation();
	const title = PAGE_TITLES[location.pathname] ?? 'Birdie';
	// The Debug tab only exists in dev builds or once switched on in Settings.
	const debug = useDebugMode();
	const tabs = debug ? [...TABS.slice(0, 2), DEBUG_TAB, TABS[2]] : TABS;
	return (
		<AppShell
			header={<NavHeader title={title} />}
			footer={<BottomNav tabs={tabs} />}
			className='max-w-md mx-auto'
		>
			<Outlet />
			<PointsOverlay />
		</AppShell>
	);
}

function DebugGate() {
	return useDebugMode() ? <DebugView /> : <Navigate to='/settings' replace />;
}

export default function App() {
	return (
		<Routes>
			<Route element={<Layout />}>
				<Route index element={<HomeView />} />
				<Route path='journal' element={<JournalView />} />
				<Route path='settings' element={<SettingsView />} />
				<Route path='debug' element={<DebugGate />} />
			</Route>
		</Routes>
	);
}
