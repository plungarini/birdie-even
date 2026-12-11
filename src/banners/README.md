# Home banners

Each folder is one banner module. `BannerCarousel.tsx` only knows the `BannerModule` contract
in `types.ts`: no banner-specific logic goes there.

## Layout

One folder per banner: `ui.tsx` is the card (the only React/CSS side), the other files are its data.
There is no barrel: code outside the carousel (HUD, widget mirror, app boot) imports the data files
directly, so it never pulls React or CSS. `shared/` holds the slot, dots, hooks and the common CSS (`banners.css`, `flow.css`, `page-dots.css`); a banner's own CSS sits in its folder.

## Adding a banner

1. Create `<name>/ui.tsx` exporting `defineBanner<Data>({ ... })`:
   - `id`, optional `priority: true` (see Order). Position is not a field: it is the group in `registry.ts`.
   - `precondition(ctx)`: `true`, `false`, or `'pending'` while it cannot be told yet.
   - `data.peek(ctx)`: synchronous cached value, same reference while unchanged.
   - `data.subscribe`, `data.load(ctx, signal)`, `data.key(ctx)`: only for data that arrives later.
   - `Component`: fills the 216px card. Content ignores taps; give inner buttons `banner-hit`.
   - `action` (optional): whole-card tap, with an accessible `label`.
2. Add it to a group in `registry.ts`.

## Order

`registry.ts` has four groups: `FIRST` (location, shown only with no place saved, then reminders, shown only while glasses reminders are off), `PINNED` (bird of the day,
weather, dawn chorus, fixed order), `SHUFFLE` (recently heard, milestone, future cards: random order, drawn once at
module load, so stable for the session) and `LAST` (support, then Even Hub apps). That list is also the hook order
of the carousel and never changes.

`priority: true` (dawn chorus) moves a card right after `FIRST`, above the pinned ones, but only if it is already
showing on the carousel's first render (e.g. the app is opened inside the 04:30-09:30 window). The sort is applied in
`BannerCarousel.tsx` to the visible list, not to the hooks. A priority card that appears later keeps its pinned slot,
so the carousel never reorders under the user's finger.

## Dismissing a card

The location and reminders cards can be dismissed (`notifyPromptDismissed` for the latter, same mechanism). The location one is a real setting: `locationPromptDismissed` in
`src/preferences.ts` (Bridge Local Storage key `birdie.preferences.locationPromptDismissed`, written by the
normal preference machinery). The card's "Don't show again" button sets it; saving a location resets it, and
Settings > Location shows "Show again" while it is on. A card-level button is a `banner-hit` element that calls
`stopPropagation`; add `banner-hit-44` to a control smaller than 44px to get a 44px tap area without changing its look.

## Behaviour you get for free

- Loading: a same-size placeholder. Nothing cached and `load` resolved null: the slide is dropped. With
  `hideWhileLoading: true` there is no placeholder either: the slide appears only once there is data.
- Reload on foreground and on regaining network; abort on unmount or key change.
- One card takes the full width, several leave a peek of the next.

## Caching

Use `createSwrCache` from `src/net/swr-cache.ts` for anything fetched: `peek` feeds `data.peek`,
`load` feeds `data.load`.

## Backgrounds and chips

`banner-flow` plus a scene (`--location`, `--recent`, `--botd`, `--support`, `--apps`, `--dawn`, `--milestone`, or for the weather `--sunny`,
`--night`, `--cloudy`, `--rain`, `--snow`, `--fog`, `--storm`). All text is white, padding is
1rem. The rasters are rendered by `src/assets/banners/render.mjs`, which fails if any is below
4.5:1 at 70% text opacity.

Every button, badge and chip is `banner-glass banner-chip` (`banner-chip--solid` when done). Text
classes: `banner-kicker`, `banner-title`, `banner-body`, `banner-meta`, `banner-credit` (the smallest, 11px). Shared rhythm: wrap the kicker row in `banner-head` (12px to the
content), `banner-title` then `banner-body` are 8px apart, and a bottom chip or credit goes in
`banner-foot` (`mt-auto`, 8px clear above).

## Bird of the day

Only the Worker picks it. There is no pick made on the phone, no earlier day's bird and no placeholder
(`hideWhileLoading`): the card appears once today's pick and its preview photo are ready, and leaves at
local midnight. A failed request is retried after 1, 2, 4 ... 32 minutes (`bird-of-the-day/retries.ts`),
and on foreground or network return.

## Link and time based cards

- `shared/open-external.ts`: `openExternal(url)` (`window.open` with `noopener,noreferrer`), used by `support` and
  `evenhub-apps`. Not verified inside the real Even WebView. External links need no `app.json` whitelist.
- `support`: only with at least 3 recorded sessions and on 1 local day in 7 (djb2 hash of `localDayKey()` mod 7).
- `dawn-chorus`: fixed 04:30-09:30 local window (the weather has no sunrise), hidden when the cached
  birding level is 'poor'. `data.subscribe` arms a timer for the next window edge, so it appears and goes
  away while the app is open; `peek` does the judging. Not interactive.
- `milestone`: life list size inside a progress ring (previous to next milestone, see `milestone/milestones.ts`:
  10/25/50/100/150/200/300/400/500/750/1000/1500/2000, then every 1000; there is always a next one), "N more to
  reach X", a stack of the 3 newest species as 32px avatars (Bird
  icon when the photo is missing or broken), a "+N this week" chip (species first identified in the last
  7 days, hidden at 0) and (from 2 weeks) the weekly streak chip. Tap opens the life list.
  **Not always visible**: it needs at least 1 species and either at most `APPROACH_WINDOW` (5) species
  below the next milestone, or at most `JUST_PASSED_WINDOW` (3) above a milestone already passed. Both
  are constants at the top of `milestone/index.tsx`. No rarity chip: `rarity` is optional per entry and
  often unset, so "rarest" would not be reliable.
