# Emanotes — Delog (development log)

A short record of what Emanotes is, how it is built, and what changed during development.

- **Live app:** https://elmersprofile-bit.github.io/Emanotes-/ (GitHub Pages, clean domain for school Wi-Fi). Pages is enabled on the `gh-pages` branch. The live address was checked on 2026-12-16.
- **Mirror:** https://emanotes-wsme1b.freebuff.site (Freebuff Sites). The shared `freebuff.site` root is listed by Google Safe Browsing as having unsafe pages, so school filters may block it.
- **Status:** working local-first web app with an installable app manifest.
- **Last update:** 2026-12-16 (timeline overlap columns, short-block layouts and touch actions, published to GitHub Pages; plus the reliability and spec-gap pass). The Flow view and iPad touch support came from commit `482eb74`.
- **Full detailed log:** [mds/devlog.md](mds/devlog.md). **Feature list:** [mds/README.md](mds/README.md). **Original spec:** [mds/SPEC.md](mds/SPEC.md).

## What Emanotes is

Emanotes is a local-first "Discipline OS". It combines tasks, time-blocking, a focus timer, daily rituals, habits, linked notes, and analytics in one app.

- Your data stays on your device. The app stores it in IndexedDB (Dexie) and keeps a small localStorage safety copy.
- It works as a static site and can be added to a home screen on a phone or tablet.
- There is no backend and no account.

## Main features

- **Today dashboard:** greeting, quick capture, discipline ring, top 3 tasks, today's schedule, deadlines, focus card, habits, and a journal shortcut.
- **Task engine:** subtasks (unlimited nesting), dependencies with cycle guard, recurrence, tags, energy, estimates, deadlines, and an Eisenhower matrix.
- **Kanban board:** To do, In progress, and Done columns with drag and drop.
- **Eisenhower matrix:** drag a task by its grip to another quadrant. Priority follows the quadrant, and a deadline moves only when urgency must change (to 24 hours from now for urgent quadrants or 72 hours from now for non-urgent ones).
- **Quick add parser:** natural-language input such as `Write report !p1 #work 90m due tomorrow 5pm ~deep`.
- **Planner:** three panes switched from tabs.
  - **Plan:** sidebar with Tree, Backlog, and Due tabs, side by side with the timeline on wide screens.
  - **Timeline:** 24-hour day with 15-minute slots, drag to schedule, block move and resize, capacity meter, week strip, jump-to-now, and Auto-plan day.
  - **Flow:** a flowchart of the plan: a day root node connects to projects, tasks, and subtasks with curved lines. Cards drag with a mouse or finger, the canvas pans, pinch or Ctrl + wheel zooms, branches collapse, and every node has its own three-dot menu. Card positions are saved on the device.
- **Focus timer:** countdown, Pomodoro, and Flowtime modes with overlay, floating HUD, scratchpad, and planned-versus-actual logging.
- **Rituals:** morning plan and evening shutdown wizards.
- **Habits:** streaks, heatmaps, weekly stats, and a last-7-days check row.
- **Discipline score:** a daily score built from tasks, blocks, habits, and deadlines, plus a 12-week consistency heatmap.
- **Notes:** rich-text editor with `[[wiki-links]]`, backlinks, word count, and an automatic daily journal.
- **Command palette and shortcuts:** search and run commands; press `?` for the shortcut list.
- **Device saving and backup:** device profile, local safety mirror, timer persistence, JSON export and import, and a "This device" panel in Settings.
- **iPad and touch:** safe-area padding, 16px form fields on touch screens (so iPadOS does not zoom on focus), larger touch areas, finger drag for planner tasks, timeline blocks, and board cards, plus pan and pinch zoom on the flowchart.
- **Customization:** five accent themes (Emerald, Sky, Violet, Amber, Rose) on a flat dark theme.

## Tech stack

- Next.js (App Router, static export) + TypeScript
- Tailwind CSS v4 + Radix UI
- Zustand for state
- Dexie (IndexedDB) for local storage
- `@dnd-kit` for drag and drop
- Tiptap for the note editor
- Recharts for analytics charts
- lucide-react for icons
- Optional Weglot language switcher and Superlog instrumentation

## Project layout

- `src/app/` — app shell, layout, global styles, and the main page.
- `src/components/` — views and UI parts: planner, tasks, today, notes, habits, analytics, focus, rituals, dialogs, toasts.
- `src/lib/` — local database, store, selectors, dates, parser, focus actions, and local mirror helpers.
- `src/hooks/` — shared React hooks.
- `mds/` — README, SPEC, and the full devlog.
- `public/` — icons, manifest, and static assets.
- `out/` — static build output (created by `npm run build`).
- `site-manifest.json` — deploy manifest for the host.

## How to run

```bash
npm install
npm run dev
```

Open http://localhost:3000.

```bash
npm run typecheck   # TypeScript check
npm run build       # static export to out/
```

## Development history

### 2026-12-15 — Base and core build

- Created the Next.js project with the local-first data layer (Dexie + Zustand).
- Built the task engine, 24-hour planner, focus timer, rituals, habits, analytics, notes with wiki-links and backlinks, command palette, and keyboard shortcuts.
- Published the static export and linked the repository to GitHub.

### 2026-12-15 — Mobile and tablet pass

- Added the responsive shell: sidebar on wide screens, bottom navigation on phones and tablets, and safe-area padding.
- Made the planner, notes, task drawer, focus timer, rituals, habits, analytics, dialogs, and toasts fit small screens.
- Added 16px form fields on small screens to stop iOS zoom. Later this rule was extended to all touch screens.

### 2026-12-15 — UI refresh and new features

- Added the Today dashboard, Kanban board, Auto-plan day, week day strip, jump-to-now, habit weekly stats, 12-week heatmap, accent themes, JSON backup, and the shortcuts sheet.
- Added the live parsed preview for quick add.
- Moved all project Markdown files into `mds/`.

### 2026-12-15 — Visual polish and new-user onboarding

- Cleaned up the visual style and added a one-screen welcome guide with optional starter tasks.
- Added a "Get started" checklist on Today that hides itself when done.
- Moved advanced filters and planner extras behind toggles so the default views stay simple.

### 2026-12-15 — Cleaner UI, iPad support, device saving, and fixes

- Flattened the visual design: solid surfaces, normal-case labels, consistent controls.
- Added the device profile, localStorage safety mirror with restore into IndexedDB, and timer persistence. Settings shows "This device" and the last save time.
- Added the web app manifest, Apple touch icon, and home-screen metadata.
- Enlarged touch targets and applied 16px fields on all touch screens.

### 2026-12-15 — Planner as a workspace

- Rebuilt the planner sidebar as a tabbed tree (Tree, Backlog, Due) with project → task → subtask rows, quick add, inline title editing, three-dot menus, keyboard navigation, and drag to the timeline or week days.
- Added inline block editing, add/remove 15 minutes, unschedule, and block drag along the timeline.
- Added timeline block hover menus and a sidebar drop zone to unschedule a block.

### 2026-12-15 — Planner flow view (flowchart)

- Added the Flow pane: a full-width flowchart of the day with a root card, project groups, task cards, and nested subtask cards, joined by curved lines with arrowheads.
- Cards drag with saved positions; the canvas pans; the toolbar has quick add, Fit, zoom, and Reset layout; branches collapse from the card edge.
- Node menus cover edit, open, add subtask, focus, schedule, complete, and delete.
- Fixed the root card label ("Today's plan") and kept the first-open zoom at 62% or more so text stays readable.

### 2026-12-15–16 — iPad touch support

- **Flow gestures:** finger drag for cards, one-finger pan, two-finger pinch zoom (45%–140%) around the point between the fingers, trackpad pinch and Ctrl/⌘ + wheel zoom, and a second finger cancels a card drag.
- **Card menus:** fixed a bug where card menus were clipped or hidden under other cards. Menus now open above all cards and keep full size at any zoom; menu rows are 40px tall on touch screens.
- **Touch targets:** added a 6px invisible halo around small controls, and made Flow toolbar buttons and the quick add field 40px tall on touch screens.
- **Drag handles:** fixed a CSS rule that overrode `touch-action: none` on buttons. Finger drag now works on Planner tree tasks, backlog items, task board cards, and timeline block grips.
- **Checks:** TypeScript and build pass. Flow and Planner gestures were tested with real touch events in Chromium at iPad portrait (820×1180) and landscape (1180×820), and the desktop mouse path was rechecked. The live site was checked after deploy.

### 2026-12-16 — Reliability and spec-gap pass

- Fixed global shortcuts: they ignore keys while a dialog is open, and Space stays with the focused button, link, tree row, flow card or tab instead of starting the focus timer. Space on the page body still starts or pauses focus.
- Added drag between Eisenhower quadrants with a clear rule, a toast that names the change, and a short hint above the grid. Works with mouse and touch.
- Backup import now validates and repairs data before writing: damaged or non-Emanotes files get a clear error and leave current data alone; older backups get safe defaults; dangling references are dropped.
- Timeline block menu steps and labels follow the slot size (15 or 30 minutes).
- Wiki-link suggestions now include daily journal notes. The journal refresh toast and tooltip name the correct day.
- Removed a 404 console error on every load by rendering the Weglot provider only when a Weglot API key exists at build time.
- Checked with typecheck, static build, and Chromium desktop and touch-emulation tests. See [mds/devlog.md](mds/devlog.md) for details.

### 2026-12-16 — GitHub Pages copy for school Wi-Fi

- The Freebuff address was blocked on school Wi-Fi. Google Safe Browsing lists the shared root domain `freebuff.site` as having unsafe pages (unwanted or malicious software), so filters that block by domain category block every site under it. The Emanotes subdomain itself tested clean.
- Added `NEXT_PUBLIC_BASE_PATH` support to `next.config.ts`, `layout.tsx` and `manifest.ts`. The static export now works under the GitHub Pages project path `/Emanotes-/`, with scripts, icons, manifest and start URL all under that path.
- Published the static build to the `gh-pages` branch at https://elmersprofile-bit.github.io/Emanotes-/ . The Freebuff address stays as a mirror.
- Data is saved per web address. To keep tasks, habits and notes, export a backup from the old address (Settings → Export) and import it on the new address (Settings → Import).
- Checked with typecheck, root build, a base-path build, and Chromium tests on the live GitHub Pages address. See [mds/devlog.md](mds/devlog.md).

### 2026-12-16 — Timeline readability, overlap columns and touch actions

- Overlapping blocks now split into equal-width side-by-side columns with a 4px gap. A new helper (`src/lib/timeline-layout.ts`) groups blocks that overlap directly or through a chain, keeps back-to-back blocks separate, and packs them in a fixed order.
- Short blocks use layouts by length: 15 minutes is one compact line with the duration badge on hover or focus; 30 minutes adds a time row with the energy dot (and a tag when there is room); 45 minutes or more shows priority, tag or project, and energy. Block height now follows the real duration, so 15-minute blocks look right in the 30-minute slot grid too.
- The hour gutter is a fixed opaque rail with 24-hour labels (`00:00`–`23:00`), solid hour lines and dashed low-opacity sub-hour lines. The current time shows as a glowing accent pill in the gutter with a 2px accent line across the day.
- Block cards use a solid surface, a 4px project or priority accent bar, and clear scheduled, in-progress, completed (muted and struck through), dragging and resizing states. Blocks show a bottom resize pill, a drag grip and an always-visible three-dot menu. On touch screens the menu and grip have 40px hit areas.
- Block menus open in a fixed layer so narrow columns and scroll areas cannot clip them, and they stay inside the screen. They close on outside taps, Escape, scroll or resize.
- The planner header wraps on narrow screens, the week strip is a 7-column grid, and the timeline and tabs use `min-w-0` and hidden horizontal overflow. The week strip stays in the header above the 24-hour scroll area.
- Checked with typecheck, root build, base-path build, Chromium at 1440×900, 1180×820, 820×1180 and 390×844, mouse drag, resize, sidebar drag and drop, slot 15/30 switching, and touch emulation for taps, menu actions and scrolling. See [mds/devlog.md](mds/devlog.md).
- Published to GitHub Pages as a new base-path build on the `gh-pages` branch (`6148273`, main `afb3342`). The live check passed: the new app files load, the hour gutter shows `00:00`–`23:00`, blocks show the menu, grip and resize controls, the block menu opens in a fixed layer, and there are no page errors, console errors or failed requests.

## Known limits and not-checked items

- App data is stored per web address. The GitHub Pages copy starts empty; export a backup from the old `freebuff.site` address and import it on the new one to move existing work.
- School Wi-Fi itself was not tested from this environment. The new address is clean in Google Safe Browsing and is not under `freebuff.site`; the school filter may still block `github.io`. If it does, ask school IT to allow the site.
- The live GitHub Pages address serves the GitHub Pages build. After code changes, rebuild with `NEXT_PUBLIC_BASE_PATH=/Emanotes- npm run build` and update the `gh-pages` branch to publish them there.

- Real iPad or iPhone Safari hardware has not been tested: iOS pointer behavior, Apple Pencil, a physical trackpad pinch, rubber-band scrolling at canvas edges, and the on-screen keyboard covering cards during inline edit. Timeline touch actions, scrolling and hit areas were tested with Chromium touch emulation.
- Dragging a Flow card onto the timeline is not included. Use the card menu to schedule.
- The Flow chart zooms around the pointer; near the edges, the scroll position stops at the content edge, so the anchored point can shift a little.
- Matrix touch drag and Flow touch gestures were tested with Chromium touch emulation, not on a physical iPad or iPhone.
- Weglot translation was only checked without an API key (the provider is now skipped); a build with a real key and generated translations was not tested.
