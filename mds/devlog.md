# Emanotes devlog

A running record of what changed in Emanotes, why, and what was checked.

## Project overview

Emanotes is a local-first "Discipline OS": tasks, time-blocking, focus timer, rituals, habits, linked notes, and analytics. The app is a static Next.js export. All data lives in the browser in IndexedDB (Dexie), with Zustand for state and dnd-kit, Tiptap, Recharts, and Radix UI for interaction and visualization.

Project documents live in `mds/`:

- `mds/README.md` — feature list, stack, and local run steps.
- `mds/SPEC.md` — the original product specification.
- `mds/devlog.md` — this log.

## 2026-12-15 — Base and core build

- Created the Next.js App Router + TypeScript + Tailwind project.
- Added the local-first data layer: types, Dexie schema (`emanotes-db`), and the Zustand store with hydrate and persistence for tasks, blocks, focus sessions, habits, habit checks, daily logs, notes, projects, and settings.
- Built the task engine: rich attributes, nested subtasks, dependencies with cycle guard, recurrence, tags, energy, and Eisenhower quadrants.
- Built the planner: backlog with drag sorting, 24-hour timeline with drag-to-schedule, block move, resize that updates estimates, capacity meter, deadlines, and current-time indicator.
- Built the focus timer: countdown, Pomodoro, and Flowtime modes; overlay and floating HUD; scratchpad; planned-vs-actual variance logging.
- Built rituals, habits and streaking, discipline score, analytics charts, linked notes with `[[wiki-links]]` and backlinks, and auto daily journal.
- Added the command palette with natural-language quick capture and global keyboard shortcuts.
- Hosted the static export with Sites and linked the repository to GitHub.

## 2026-12-15 — Mobile and tablet pass

- Added responsive shell: sidebar at `lg+`, bottom navigation below `lg`, safe-area padding, and `viewport-fit=cover`.
- Planner: Backlog/Timeline tabs on phones, side-by-side from `md`; touch drag grip on blocks; calendar button to schedule into the next free slot.
- Notes: list/editor switch on phones with a Back button; two-pane layout from `md`.
- Task drawer: full screen on phones with larger touch targets; subtask actions stay visible on touch.
- Focus overlay and HUD: timer first on mobile, larger buttons, HUD above the bottom nav.
- Rituals, habits, analytics, dialogs, and toasts: responsive layout and touch-friendly controls.
- Small screens: 16px form fields to stop iOS zoom; removed hover-only blockers where touch has no hover.
- Added optional Weglot translation support and language switcher.

## 2026-12-15 — UI refresh and new features

### Design and shell

- New visual tokens and atmosphere: softer surface layers, ambient accent glow background (`.app-bg`), frosted glass headers and sidebar, gradient hero cards, refined scrollbars and focus outlines.
- Reworked sidebar: gradient brand mark, active nav marker, circular discipline ring, rituals, keyboard shortcuts button, and live shortcut hints.
- Reworked bottom navigation for phones and tablets with six views, compact labels, active pill, and safe-area padding.
- Top bar: current view icon and hint, global "Search or jump…" button on desktop, help and settings controls, date on wide screens.
- Added reduced-motion support, press feedback, and shared animation helpers.
- Added `ProgressRing` and reusable card/polish styles.

### New features

- **Today dashboard** (new first view, shortcut `1`): hero greeting, quick capture with parsed preview, discipline ring, four stat cards, top 3 non-negotiables with inline add/remove/complete, today's schedule with current-block highlight, deadlines to watch, focus card (timer controls or suggested next task), habits today, score breakdown, and a button to open today's journal.
- **Kanban board** in Tasks: three columns (`To do`, `In progress`, `Done`) with drag handles, drag preview, mobile horizontal snap scrolling, dependency-aware completion, and proper reopen when dragging a done task back.
- **Auto-plan day** in Planner: fills free slots with the highest-priority unblocked backlog tasks, respecting waking hours and remaining capacity; also available from the command palette.
- **Week day strip** in Planner with block activity dots, plus **jump-to-now** and current-block highlight on the timeline.
- **Habits**: weekly summary cards (active habits, current best streak, 7-day completion, all-time best) and a last-7-days quick check row per habit for retroactive check-ins.
- **Analytics**: 12-week discipline consistency heatmap with tooltips and legend; stat cards refreshed; charts follow the accent color.
- **Command palette**: flat grouped list; searches existing tasks, notes, and projects while typing; new commands for today's journal, auto-plan, settings, and shortcuts; `>` still limits to commands.
- **Settings**: accent theme picker (Emerald, Sky, Violet, Amber, Rose), applied through CSS variables; JSON backup export and import for all local data.
- **Shortcuts sheet**: press `?` or use the help button; lists global, navigation, and focus shortcuts.
- **Task engine**: live parsed preview under quick add; priority color edge on each list row.
- **Notes**: note/journal count and icon in the vault header, word count in the editor header, and refined list cards.
- **Today onboarding**: new users land on the Today dashboard; workspace still hydrates fully offline.

### Data changes

- `ViewId` now includes `today`; default view is `today` and shortcuts shift to `1`–`6`.
- `Settings.accent` added with default `emerald`; older saved settings merge with defaults on hydrate.
- Store gained `exportData` and `importData` for full-workspace backup and restore.
- `ui-store` gained `settingsOpen` and `shortcutsOpen`.

### Docs

- Moved all project Markdown files into `mds/`.
- Updated README with the new features and shortcuts.
- Added this devlog.

### Verification

- `npx tsc --noEmit --incremental false` passes.
- `npm run build` passes; static output is written to `out/`.
- Preview browser checks at 1280×800 and 390×844:
  - Today: quick capture parsed `P1`, `45m`, `#work` and `due tomorrow 5pm`; the parsed preview, add-to-top-3, discipline ring and stats updated.
  - Planner: week strip rendered 7 days; Auto-plan day moved the backlog task into a free slot (capacity 1h 15m planned); Now button present; capacity meter updated.
  - Tasks board: three columns; mouse drag moved a task from To do to Done and completed it through the dependency guard.
  - Habits: last-7-days row rendered 7 buttons per habit; tapping Monday and today toggled checks and updated the 7-day completion stat to 50%.
  - Analytics: 12-week consistency heatmap rendered 84 cells; 5 charts rendered.
  - Command palette: Ctrl+K opened it; typing `launch` found the existing task beside the create option; Esc closed it; it fits 390px width.
  - Shortcuts: `?` opened the sheet; Esc closed it.
  - Settings: 5 accent swatches; Sky saved and set `--color-accent: #38bdf8`; Emerald restored; export downloaded `emanotes-backup-2026-12-15.json`; a valid backup import restored the task and violet accent; an invalid file kept the dialog open.
  - Phone: six bottom-nav items, hidden sidebar, no horizontal page overflow on Today, Planner and Tasks; the board scrolls sideways inside its own strip.
- Not checked: real finger drag/resize on a physical phone or tablet; the Git push and live site deploy are separate steps.

## 2026-12-15 — Visual polish and new-user onboarding

### Why

The UI felt a little rough and new users met six dense views, many filters and hard-to-read labels before doing anything useful.

### Visual refresh

- New neutral dark palette with softer surface layers, clearer muted text, a calmer background glow and tighter type tracking.
- Added a shared primary button style (`.btn-primary`) and a soft top highlight on cards.
- Cleaner sidebar: grouped Workspace and Routines, open task count, no shortcut keycaps on every row and no shortcut hint grid. Settings and Shortcuts moved to the sidebar footer.
- Cleaner top bar: search, New task and Settings only. Duplicate ritual and help buttons were removed.
- Friendlier discipline labels: Building, Steady, Solid, Excellent.
- Toasts moved above the bottom nav on phones so they no longer cover the top bar.

### New-user flow

- Added a one-screen welcome guide for first-time users: three short points and two choices, "Add a few starter tasks" or "Start with a blank page". Existing workspaces skip it.
- "Add a few starter tasks" creates three real tasks (one scheduled today with a deadline and notes), top 3 picks, two time blocks today and two daily habits through the normal store actions. Users can edit or delete them.
- Added a "Get started" checklist on Today with five steps: capture a task, pick today's top 3, plan a time block, add a habit, write a note. Each row opens the right place, checks itself from real data, shows progress, hides at 5/5 and can be dismissed.
- Blank workspaces now show only the hero, quick capture and the checklist. Stats, schedule, habits and journal cards stay hidden until data exists.
- Settings gained a Help section with "Show welcome guide" and "Keyboard shortcuts".

### Less clutter

- Tasks: advanced filters (project, status, energy, sort, priority) sit behind a Filters button with an active count. The view is titled "Tasks". Rows show fewer badges; energy details stay in the drawer.
- Planner: morning and evening rituals, timeline slot size and "Open task list" moved into a More menu. Auto-plan day is the single primary action.
- Task drawer: dependencies and recurrence sit behind "More options". A blocker or repeat rule opens it automatically.
- Command palette: the empty state shows only the six view jumps; capture and search appear as you type.

### Data changes

- `Settings` gained `onboarded` and `checklistDismissed` (default `false`). Older stored settings with real data are treated as onboarded, and old backups restore as onboarded when they contain data.
- Store gained `seedStarterData()`.
- `scoreTone` labels changed to Building, Steady, Solid and Excellent.

### Docs

- Updated README feature list for onboarding, simpler defaults and the new palette.

### Verification

- `npx tsc --noEmit --incremental false` passes.
- `npm run build` passes.
- Preview browser checks at 1280×800 and 390×844 on a cleared database:
  - Fresh load showed the welcome dialog. "Start with a blank page" opened Today with greeting, quick capture, Get started 0/5 and no empty stats or cards.
  - Settings → Show welcome guide → "Add a few starter tasks" created 3 tasks, 2 blocks, top 3 picks and 2 habits. Today showed 1h 15m planned and checklist 4/5.
  - Tasks hid filter selects until Filters was clicked. The task drawer hid Dependencies until More options was clicked.
  - Planner More menu listed Morning plan, Evening shutdown, Timeline slot and Open task list. Clicking outside closed it.
  - Ctrl+K showed only six Go to items. Settings' welcome guide reopened and "Start using Emanotes" closed it.
  - Phone: no horizontal overflow on Today, Planner or Tasks. Top bar showed Search, New and Settings. Checklist and cards fit 390px. No page errors.
- Not checked: real finger drag on a physical phone or tablet. The live site was not redeployed in this pass.

## 2026-12-15 — Cleaner UI, iPad support, device saving and fixes

### Why

The UI still carried gradients, glows, boxed icons and many tiny uppercase labels. Some iPad layouts were cramped, touch had a few dead ends, and the app did not clearly show that work is tied to the device and restored on return.

### Cleaner UI

- Flatter, quieter look: solid surfaces, no gradient cards or glow shadows, one faint accent light at the top of the background, a solid accent primary button, and a simple accent icon mark.
- Sidebar: flat brand mark with "Saved on this device" under the name, normal-case group labels, a simple active row, and a plain discipline card.
- Top bar: view title only (no icon tile), a unified 40px search, New task and Settings cluster, and the view hint only on wide screens.
- Today: plain hero with the accent full stop, simpler stat cards (small icon and muted label), flat card headers, and quieter score details.
- Tasks, Planner, Notes, Habits and Analytics: flat headers, sentence-case section labels, simpler empty states, note editor content limited to a readable column, cleaner board columns (no icon tiles, no tags/energy badges on cards), and lighter backlog cards.
- Shortcuts, Settings, rituals, focus HUD and command palette group labels use normal-case text.

### iPad and touch support

- Planner shows Backlog/Timeline tabs up to `lg` (1024px) so iPad portrait is not squeezed; the side-by-side layout starts at `lg` with a 300px backlog, 340px at `xl`.
- Task board uses horizontal snap columns below `1100px` and three columns from `1100px`; the Eisenhower matrix uses two columns from `1100px`.
- Backlog cards moved their schedule and focus buttons to a bottom row so titles no longer wrap into a narrow column.
- 16px form fields now apply on all touch screens (`hover: none` and `pointer: coarse`), not only under 768px, so iPadOS Safari does not zoom on focus.
- Larger touch targets on the top bar, filters, view switch, task rows, board handles, backlog controls, habit buttons and swatches, timeline grip, dialogs and the task drawer.
- Added a web app manifest, 180px Apple touch icon and 192/512 maskable icons, plus `apple-mobile-web-app` metadata and the matching theme color. The app can be added to the iPad home screen and runs without browser chrome.
- Backlog complete check is visible on touch; the timeline drag grip is 32px on touch screens.

### Device saving

- New `device.ts` stores a device profile in localStorage: id, name (for example "iPad · Safari"), platform, browser, screen size, first visit and last visit. It updates on every visit.
- The browser is asked for persistent storage (`navigator.storage.persist`) so the workspace is not evicted under storage pressure.
- IndexedDB stays the source of truth. A debounced localStorage safety copy (`emanotes-local-save-v1`) saves the full workspace, plus on page hide and tab switch. If IndexedDB comes back empty, hydration restores the copy into both the app and the database. If the database is unavailable, a good copy is never overwritten.
- A running or paused focus timer is saved in localStorage (`emanotes-timer-v1`), restored after a reload, and cleared when stopped or idle.
- Settings gained a "This device" card: device name, short device ID, screen size, kept-on-device badge, counts, last saved time, and a note on moving work with backups. The sidebar shows "Saved on this device" and the welcome copy now says the work is saved on this device.

### Other fixes

- Task drawer header shows a scheduled chip (time plus Unschedule) so a block can be removed on touch, where the timeline hover actions are hidden.
- Sidebar view buttons now have accessible names.
- Theme color meta now matches the app background (`#0a0a0c`).
- Morning and evening ritual headings and remaining tracked labels were simplified.

### Docs

- README feature list updated for device saving, iPad support and the flat theme.

### Verification

- `npx tsc --noEmit --incremental false` passes.
- `npm run build` passes; `out/manifest.webmanifest` and the icon PNGs are emitted and served with 200.
- Preview browser checks (cache-busted local build):
  - Fresh load on an iPad portrait size (820×1180): welcome guide, starter tasks, and the device profile saved (`Windows · Chrome`, screen `820 × 1180`). The device ID stayed the same after reload and `lastSeenAt` moved forward.
  - After adding work, the local safety copy held the tasks, blocks, habits and notes with a fresh `savedAt`. Settings showed "This device" with the device name, ID, counts and last saved time.
  - Deleted only IndexedDB (from a same-origin page without app code) and reloaded: all tasks came back from the safety copy, no welcome dialog, and the tasks were written back to IndexedDB.
  - Added a task, started a focus timer, reloaded: the task was still there, the timer came back with `status: running`, and stopping it removed the saved timer key.
  - iPad landscape (1180×820): sidebar with the "Saved on this device" line, Planner split view without tabs (300px backlog, readable titles), Board in three columns, Notes in two panes with a readable editor column, Habits and Analytics without overflow.
  - iPad portrait (820×1180): Planner tabs visible, Board scrolls sideways in three snap columns, no horizontal overflow in any view.
  - Touch emulation (`hover: none`, `pointer: coarse`): quick capture field computed 16px font size, timeline drag grip shown at 32×32.
  - Task drawer for a scheduled task shows `5:45 PM · Unschedule` in the header.
  - Phone (390×844): no horizontal overflow in any of the six views.
  - No page errors in the checked flows.
- Not checked: real iPad Safari hardware (home-screen install, touch drag and resize by finger), persistent storage grant in Safari, and restoring after Safari evicts site data.

## 2026-12-15 — Planner as a full workspace

### Why

The Planner had a flat backlog list and a timeline. It did not show projects or subtasks, and users could not edit a node or open actions without leaving the view. The goal was to make the Planner feel like its own app: a tree you can navigate and edit, menus on every node, and blocks you can drag around the timeline and across days.

### Planner sidebar

- The left panel is now a tabbed navigator: **Tree** (all open tasks), **Backlog** (open tasks not planned for this day), and **Due** (overdue and upcoming deadlines), each with a count.
- **Tree**: group rows for each project (with its color dot) plus a "No project" group. Tasks nest under their group and subtasks nest without limit under their tasks. Each row shows a priority dot, completion check, subtask progress, and a time chip when scheduled for the day (or a day chip when scheduled elsewhere).
- Quick add form at the top of the tree parses natural-language input (`!p1`, `#tag`, `45m`, `due …`, `~deep`) and adds the task to "No project".
- **Edit in place**: choose "Edit title" from the three-dot menu, or press F2 when a tree row has focus. Enter or blur saves, Escape cancels. Titles can wrap to two lines.
- **Three-dot menus**: task menu has Edit title, Open details, Add subtask, Start focus, Schedule at next slot / Move to this day / Unschedule, Mark complete, and Delete task. Subtask menu has Edit title, Mark done / not done, Add nested subtask, Open parent task, and Delete subtask. Project menu has New task in project and Collapse/Expand project. Inline add-subtask input supports Enter to add and Escape to cancel.
- Clicking a task or subtask opens the task drawer; the check buttons complete the task or subtask (with the dependency guard and a toast when blocked).
- **Keyboard tree**: one tab stop enters the tree, then Up/Down, Home/End move between visible rows, Left/Right collapse and expand, Enter/Space opens or toggles, and F2 edits.
- **Drag from the tree**: task rows have a grip handle. Drag a task onto a timeline slot (schedules at that time), onto a week day button (schedules in the next free slot on that day), or onto a backlog card (reorders the backlog).

### Timeline and week strip

- Each timeline block has a hidden-until-hover three-dot menu for pointer devices: Edit title (inline input on the block), Open task details, Start focus, Add 15 min, Remove 15 min, and Unschedule. The old Play and X hover icons are replaced by this menu.
- Blocks can still be dragged by the body (mouse) or the grip (touch) to move around the timeline, and resized from the bottom; the resize grip uses the block group so the dot still highlights on hover.
- Week day buttons are drop targets: drop a block on a day to move it there at the same start time, or drop a backlog or tree task on a day to schedule it in that day's next free slot. Drop target highlight shows while hovering.
- While dragging a block, the sidebar shows a "Drop here to unschedule the block" target at the top. Dropping a block there, or on a backlog card, moves the task back to the backlog and shows a toast.
- Timeline hint text now mentions moving blocks and dropping them on a day.

### Mobile and tablet

- The outer Planner tabs below `lg` are now Plan and Timeline; the sidebar keeps its inner Tree, Backlog and Due tabs.
- Scheduling from the tree menu switches to the Timeline pane on small screens.

### Docs

- README feature list updated for the Planner tree and timeline block menu.

### Verification

- `npx tsc --noEmit --incremental false` passes.
- `npm run build` passes.
- Preview browser checks at 1180×820, 820×1180 and 390×844:
  - Fresh load opened Planner with Tree / Backlog / Due tabs and a "No project" group holding the open tasks, with 5:45 PM and 6:45 PM chips on scheduled tasks.
  - Task three-dot menu listed all items; Edit title renamed the task inline and saved to the local copy. Add subtask, nested subtask, subtask rename, mark done and delete subtask all saved correctly.
  - Quick add `Plan weekly review !p1 45m` created a P1 task in the tree. Backlog and Due tabs showed the right lists.
  - Keyboard: Tab focus moved into the tree; Up/Down moved between rows across levels; Left collapsed a task with subtasks and hid its child; Right expanded it again.
  - Project flow: created "Launch website" in the Tasks Projects dialog; Planner showed the project group with "No open tasks.", its menu listed New task in project and Collapse project, and the new task opened in the drawer, was renamed to "Design landing page", saved with the project, and showed under the group. Collapsing and expanding the group worked.
  - Timeline block hover menu listed Edit title, Open task details, Start focus, Add 15 min, Remove 15 min and Unschedule. Add 15 min changed the block from 45 to 60 minutes; Remove 15 min changed it back to 45; Edit title renamed the task and the block; Open task details opened the drawer with the new title in the title field; Unschedule removed the block.
  - Dragging a tree task onto a timeline slot created a block at the slot and showed the time chip in the tree. Dragging a tree task onto Wednesday scheduled it on that day's first free slot. Dragging a block moved it to a new start time. Dragging a block onto Friday moved it to that date. Dragging a block over the sidebar showed the drop target; dropping it removed the block, showed the toast and cleared the tree chip.
  - iPad portrait (820×1180): Plan/Timeline outer tabs, inner Tree/Backlog/Due tabs, tree rows readable and touch-sized, Timeline pane rendered, no horizontal overflow.
  - Phone (390×844): no horizontal page or sidebar overflow; tree, quick add and all three inner tabs fit.
  - No page errors in the checked flows.
- Not checked: real finger drag and drop on iPad or phone hardware; the pointer-only block menu on touch devices (tree menus and the task drawer cover touch editing); dragging a task from the tree onto an open backlog card to reorder (same handler as backlog cards, not exercised by mouse).

## 2026-12-15 — Planner flow view (flowchart)

### Why

The Planner tree was a list. The goal was a flowchart-like map: nodes and connecting lines that show how the day's plan branches from projects into tasks and subtasks, where each node is editable, movable, and has its own actions.

### What changed

- **New Flow pane**: the Planner now has three tabs under the header at every screen size: **Plan** (sidebar with Tree, Backlog, Due plus the timeline side by side on wide screens), **Timeline** (timeline only), and **Flow** (full-width flowchart canvas). On small screens Plan shows the sidebar, Timeline the timeline, and Flow the canvas.
- **Flowchart layout**: a root card ("Today's plan" with the open and scheduled counts, or "Plan · date" for other days) branches left to right into project groups (one card per project, plus "No project") and then into task cards and nested subtask cards. Columns step right by level and parents are centered on their children. Curved connectors with arrowheads join parent and child.
- **Node cards**: group cards show the project color, name, open task count, and menu. Task cards show the priority bar, completion check, two-line title, estimate, schedule chip (time on this day, or day label when scheduled elsewhere), subtask progress, and menu. Subtask cards show the check, title, and menu. Cards with children have a small collapse/expand button on their right edge that hides or shows the whole branch.
- **Editing and actions**: every group, task, and subtask has the same three-dot menu actions as the tree: Edit title (inline input in the card), Open details, Add subtask (creates a card and opens an inline title input; Escape or empty title removes the new subtask), Start focus, Schedule at next slot / Move to this day / Unschedule, Mark complete, Delete. Group menu has New task in project (creates a card and opens an inline title input) and Collapse/Expand branch. Cards are keyboard focusable: Enter/Space opens, F2 edits.
- **Canvas interaction**: drag any card to move it; positions are stored as offsets in localStorage (`emanotes-flow-offsets-v1`) so the arrangement survives reloads. Drag empty canvas space to pan. Toolbar has quick add (natural-language parsing), Fit, zoom out/in with a percentage, and Reset layout (clears saved offsets). The first open auto-fits the chart but keeps at least 62% zoom so node text stays readable; the Fit button can zoom out further.
- **Node editing corrections**: the tree rows no longer have a double-click handler (a single click already opens the task panel, so double-click could not work). Inline edit in the tree is through the three-dot menu or F2 on a focused row.
- **Mobile**: cards and the canvas use touch-safe pointer handling; drag a card to move it or drag empty space to pan; the toolbar wraps to fit phones.

### Docs

- README feature list updated for the Flow pane, planner panes, and flowchart features.

### Verification

- `npx tsc --noEmit --incremental false` passes.
- `npm run build` passes.
- Preview browser checks at 1180×820, 820×1180 and 390×844:
  - Header tabs showed Plan, Timeline and Flow. Flow showed 13 cards and 12 connectors, root card "Today's plan / 8 open · 0 scheduled", auto-fit at 62%, quick add, Fit, zoom and Reset layout controls.
  - Task menu listed Edit title, Open details, Add subtask, Start focus, Schedule at next slot, Mark complete and Delete task. Add subtask created a new card in edit mode; typing a title and pressing Enter saved "Collect copy from team".
  - Edit title renamed "Plan weekly review" to "Plan the weekly review" in the card and in the saved data.
  - Dragging a card moved it from 600,522 to 737,583 and saved offset `{dx: 137, dy: 61}` in localStorage; no task panel opened after the drag. Reset layout cleared the saved offsets.
  - Collapsing "Read 15 pages daily" hid its subtask card and changed the edge button to Expand; expanding showed it again.
  - Quick add `Draft launch checklist !p2 30m` added a card under No project. New task in project created a card in edit mode; "Book domain name" saved with the Launch website project id.
  - Zoom in raised the view from 62% to 96%. Dragging empty canvas space panned the view (scrollLeft 0 → 106). Fit recalculated the zoom for the viewport.
  - Plan tab showed the sidebar and timeline together on desktop; Timeline tab hid the sidebar and unmounted the flow.
  - iPad portrait (820×1180): Flow fitted at 68%, no horizontal overflow, toolbar fit on one row. Phone (390×844): no horizontal page overflow, three tabs fit at 36px height, quick add and all canvas controls visible, Fit set zoom to 45%.
  - No page errors.
- Not checked: real finger drag and pan on iPad or phone hardware; wheel or pinch zoom (only the toolbar buttons and Fit are wired).

## 2026-12-15 — iPad touch support (flow gestures, menus, drag handles)

### Why

The flow view had only mouse and single-pointer checks. On an iPad, users need finger drag for cards, one-finger pan, two-finger pinch zoom, menus that stay readable on a zoomed canvas, and drag handles that keep working when a finger moves on them. The first touch pass found three concrete iPad problems: node menus were clipped by the cards or painted under neighbouring cards, menus were tiny at 62–68% zoom, and the global touch rule for buttons overrode `touch-action: none` on drag handles, so finger drags could be taken over by page scrolling.

### What changed

- **Flow gestures**: card drag, canvas pan and pinch zoom now share one pointer state. A finger drag on any card (including the root card) moves it with a threshold of 8px for touch; drag empty space to pan. Two fingers pinch zoom between 45% and 140% around the midpoint between the fingers, so the chart point under the fingers stays put while zooming and moving both fingers pans too. If a second finger lands during a card drag, the card returns to where it was and the pinch takes over. Lifting one finger after a pinch continues as a pan with the other finger. Clicks are blocked right after a drag or pinch so a drag does not open the task panel or a menu.
- **Trackpad / mouse zoom**: Ctrl (or ⌘) + wheel, including pinch on an iPad trackpad, zooms around the pointer. Plain wheel and trackpad scroll still scroll the canvas. Toolbar zoom buttons and Fit use the same zoom function.
- **Node menus on the canvas**: cards no longer clip their menu, node wrappers no longer trap a menu below sibling cards, and `PlannerMenu` accepts an optional `menuScale` value so the flow passes `1 / zoom`. The menu keeps its full screen size at any zoom level (for example 208×321px at 68% zoom). On touch screens menu rows are 40px tall. The flow now renders node cards in layout order without a wrapper z-index, so an open menu sits above all cards and the collapse buttons sit above cards.
- **Touch targets**: a `.tap-target` helper adds an invisible 6px halo around small controls (flow menu buttons, complete checks, subtask checks, branch collapse buttons). Flow toolbar buttons and the quick add field grow to 40px on coarse pointers. Tree, backlog, board and timeline handles already had larger sizes from the earlier iPad pass.
- **Drag handles on touch**: the global `@media (pointer: coarse)` rule now skips elements with the `.touch-none` class (`button:not(.touch-none)`, `[role="button"]:not(.touch-none)`, `a:not(.touch-none)`). Handles on the tree, backlog, task board, timeline grip and flow cards keep `touch-action: none`, so the browser does not cancel a drag as a scroll. Other buttons keep `touch-action: manipulation`.

### Docs

- README feature list updated: flow finger drag, pinch zoom, Ctrl + wheel, full-size menus at any zoom, and the iPad bullet now lists touch drag and pinch zoom.

### Verification

- `npx tsc --noEmit --incremental false` passes.
- `npm run build` passes.
- Real touch events in Chromium (a context with touch enabled, 820×1180 portrait and 1180×820 landscape, coarse pointer and no hover, 2× pixel density):
  - Flow at 820×1180: quick add field 16px font and 40px tall, Fit/zoom/Reset controls 40px tall, auto-fit 68%, no page errors.
  - Tap on "Write the project update" opened the Task details drawer; Escape closed it. Finger drag on "Plan the weekly review" moved it 70×45 screen px, saved offset `{dx: 103, dy: 66}`, opened no drawer, and a tap after the drag opened the drawer as expected. Pointer events were `pointerType: touch`.
  - Tap on the card menu opened a 208×321px menu; all seven rows were 40px tall and hit-testing at each row centre returned the menu, not the cards behind it. Tapping Edit title opened the in-card input at 16px; Escape cancelled. Tapping outside closed the menu.
  - Pinch out on the canvas zoomed 68% → 127%; the chart point under the finger midpoint stayed at (441.2, 441.2) → (440.9, 440.9) layout px. One-finger pan moved scrollLeft 260 → 330 and scrollTop 260 → 306 (clamped by the content edge). Finger drag on a card at 127% moved it 49×41px with no drawer. Pinch in clamped at 45%. Fit tap returned to 68% and scrolled to the top-left; Reset layout tap cleared saved offsets.
  - A pinch with one finger on a card zoomed 68% → 78%, left the card's saved offset empty, and opened no drawer.
  - Ctrl + wheel with three wheel steps zoomed 68% → 99%; the chart point under the pointer kept its horizontal position (514.7 → 514.1 layout px); the vertical position shifted because at these zoom levels the chart is shorter than the canvas, so the scroll position clamps.
  - iPad landscape (1180×820) with tree and timeline side by side: finger drag on the tree drag handle for "Design landing page" to the 10:00 slot created a block on 2026-12-15 at 600 minutes for 30m and showed the toast "Scheduled “Design landing page” at 10:00 AM (30m)". Finger drag on the block's grip moved it from 600 to 630 minutes. No `pointercancel` events fired, and the handle computed `touch-action: none`.
- Mouse regression at 1180×820 with a fine pointer: card drag moved 60×40px and saved offset `{dx: 97, dy: 65}` with no drawer; click opened the drawer; menu was 208×265px with 32px rows, all on top; Escape closed it; zoom buttons went 62% → 82%; mouse pan scrolled the canvas (clamped at 13px sideways, 60px down); Ctrl + wheel zoomed 50% → 83%.
- Not checked: real iPad or iPhone Safari hardware: pointer capture behaviour on iOS, Apple Pencil, pinch gestures on a physical trackpad, rubber-band scrolling at canvas edges, and the on-screen keyboard covering cards during inline edit. Safari's own gesture recognition may differ from Chromium touch emulation.
- Not included: dragging a flow card onto the timeline to schedule it (flow nodes schedule through their menu); double-tap to zoom on the canvas.

## 2026-12-16 — Reliability and spec-gap pass

### Why

An audit of the app against `mds/SPEC.md` and the keyboard, import, planner and task-board code found five gaps: the global shortcuts took over Space on focused controls and keys on open dialogs, the Eisenhower matrix had no drag between quadrants (the spec lists it), backup import accepted damaged data, timeline block menu items hard-coded 15-minute steps even with 30-minute slots, and two small copy issues. A browser check also showed a 404 for `/translations/en.json` on every load when Weglot had no API key, and wiki-link suggestions skipped daily journal notes.

### What changed

- **Global shortcuts (`app-shell.tsx`)**: shortcuts now ignore the keyboard while any dialog is open (including the Projects dialog). Space is left to the focused control (buttons, links, tree rows, flow cards, tabs, menus and similar), so the focused control does its normal action. The documented Space shortcut still starts or pauses focus when nothing interactive is focused.
- **Eisenhower matrix drag (`eisenhower-matrix.tsx`, new `src/lib/quadrants.ts`)**: each row has a drag grip (mouse, touch and pen through dnd-kit). Drop a task on a quadrant and its priority follows the quadrant (q1 → P1, q2 → P2, q3 → P3, q4 → P4). Urgency is met by moving a missing or far deadline to 24 hours from now (urgent quadrants) or a deadline inside 48 hours to 72 hours from now (non-urgent quadrants). Deadlines that already fit are left alone. A toast names the new quadrant, priority and any moved deadline. A short hint above the grid explains the rule.
- **Backup import (`src/lib/backup.ts`, `store.ts`)**: new `parseBackup()` validates and normalizes the whole snapshot before any data is written. Invalid JSON, wrong app tags, empty files, non-list collections and entries without an id return a clear error and do not touch current state or IndexedDB. Missing optional fields in older backups get safe defaults; blocks and habit checks pointing at missing tasks or habits are dropped; project and blocker references are cleaned; duplicate ids are collapsed; settings values are range-checked. A backup with no workspace data at all is rejected.
- **Timeline block menu (`timeline.tsx`)**: “Add N min” and “Remove N min” now use the configured slot size (15 or 30 minutes) for both the label and the step.
- **Copy**: the command palette empty state now explains that no commands match and how to delete `>` to capture a task. The journal refresh toast names the actual journal day and the tooltip says “that day's tasks”.
- **Wiki links (`links.ts`)**: `[[` suggestions now include daily journal notes, so every note can be linked.
- **Weglot 404 (`layout.tsx`)**: `WeglotProvider` renders only when `WEGLOT_API_KEY` is set at build time. Without the key the provider requested a missing `/translations/en.json`, which caused a 404 and a console error on every load.

### Docs

- README updated for matrix drag, slot-sized block steps, and import validation.
- Added `Delog.md` (short project development log) and this session's `AUTOPILOT_LOG.md` at the repository root.

### Verification

- `npx tsc --noEmit --incremental false` passes (exit 0).
- `npm run build` passes (exit 0); static export writes the same 5 routes.
- Browser checks on the fresh build (Chromium, 1280×900 desktop, plus a touch-enabled context at 1180×1400 with `pointer: coarse`):
  - **Shortcuts**: Space on the focused Settings button opened Settings (not Focus mode); pressing `3` while Settings was open did not switch views; pressing `n` while the Projects dialog was open did not open the command palette; Space on the page body still opened Focus mode, and Stop & exit closed it. `?` still opened the shortcuts sheet.
  - **Matrix drag (mouse)**: dragged “Move me to q3” from q4 to q3 (P4, no deadline → P3, deadline 24 hours ahead); “Clear inbox and reply to key emails” from q2 to q4 (P2 → P4, deadline stayed null); “Write a short project update” from q1 to q2 (P1 → P2, deadline moved to 72 hours ahead); “Pay the bill” from q3 to q1 (P3 → P1, existing deadline stayed). Each task appeared in the target quadrant, a toast named the change, the mirror held the new fields, and no task drawer opened. The grip computes `touch-action: none`.
  - **Matrix drag (touch)**: with real touch events, dragging “Touch move” from q4 to q1 on a coarse-pointer context moved it to Do first with P1, no deadline, and the toast “Moved “Touch move” to Do first — priority P1.”
  - **Import**: five damaged files were rejected with the exact messages (“This file is not valid JSON.”, “This file is not an Emanotes backup.”, “Task 1 is missing a valid id. The file may be damaged.”, `The backup is damaged: "tasks" is not a list.`, “This backup file has no workspace data.”); the workspace kept its 3 tasks and settings, and Settings stayed open. A valid backup with a minimal task (`title` + `priority` only), a dangling block, a ghost blocker and a daily log with missing lists restored with “Backup restored.”: 4 tasks, the minimal task repaired (estimate 30m, todo, empty subtasks/tags, order 3), the dangling block dropped, the sky accent applied and the imported task visible in the Tasks view.
  - **Slot size**: with Timeline slot size set to 30 minutes, scheduling “Read 10 pages of a book” on Dec 16 placed a 30-minute block at 06:00; the block menu listed “Add 30 min” and “Remove 30 min”; Add 30 min changed the block to 60 minutes and the task estimate from 20 to 60.
  - **Copy**: `>zzzz` in the command palette showed “No commands match “>zzzz”. Delete the > to capture a task, or press Esc to close.”; refreshing a journal showed the tooltip “Rebuild this journal from that day's tasks, focus sessions and scratchpad” and the toast “Journal refreshed for Tuesday, December 15, 2026.”
  - **Wiki links**: typing `[[Jo` in a new note listed “Journal — Dec 15, 2026” with the Note tag.
  - **Smoke pass**: all six views opened via shortcuts 1–6 with the right top-bar title; no page errors, no console errors and no 404 responses after the Weglot fix.
- Not checked: a real iPad or iPhone (touch drag on the matrix was tested with Chromium touch emulation only), connecting Weglot with a real API key, and the production deploy of this pass.
- Pre-existing note: dnd-kit adds its own hidden `role="status"` live region during drags; toasts are also `role="status"`, so scripts should read all status elements, not only the first.


## 2026-12-16 — GitHub Pages copy for school Wi-Fi

### Why

The live `emanotes-wsme1b.freebuff.site` address was blocked on school Wi-Fi. The root domain `freebuff.site`, shared by many Freebuff-hosted sites, is listed by Google Safe Browsing as having pages with unwanted or malicious software (last updated 2026-12-09), and a school-filter category lookup rated the root as “Malware / Phishing / Suspicious” and “Parked / For-Sale Domains”. The Emanotes subdomain itself tested clean (“Web-based Applications”, “Computers & Technology”, “Education/Reference”; `cipa_safe: true`) and returned HTTP 200, so the block comes from the shared domain's reputation, not from the app. A separate address outside `freebuff.site` is needed.

### What changed

- `next.config.ts`: optional `NEXT_PUBLIC_BASE_PATH` feeds Next's `basePath`. The variable is empty for root hosts, so the Freebuff build keeps root-relative assets.
- `src/app/layout.tsx` and `src/app/manifest.ts`: icons, the manifest link, `start_url`, `scope` and manifest icon sources use the same base path.
- The base-path static export was published to the root of the `gh-pages` branch (with `.nojekyll`, so `_next` is served) at https://elmersprofile-bit.github.io/Emanotes-/ .
- `Delog.md` and `mds/README.md` now list both addresses, the GitHub Pages build command, and the per-address data note.

### Verification

- `npx tsc --noEmit --incremental false` passes (exit 0).
- Root `npm run build` passes (exit 0) and still emits root-relative `/_next` assets (no `/Emanotes-` prefix).
- Base-path build `NEXT_PUBLIC_BASE_PATH=/Emanotes- npm run build` passes (exit 0). Every script, stylesheet, icon and manifest link in `index.html` starts with `/Emanotes-/`; `manifest.webmanifest` has `start_url` and `scope` of `/Emanotes-/` and prefixed icon sources.
- Chromium check of that build served under `/Emanotes-/` (1280×900): page title “Emanotes · Discipline OS”, welcome dialog opened, “Add a few starter tasks” created 3 tasks, and a reload kept them (`emanotes-local-save-v1` mirror held 3 tasks). Icon links and the manifest link were prefixed; there were no root-relative asset references and no page errors. The workspace preview proxy refused the browser's own manifest request with 403, while a page `fetch` of the same URL returned 200; the manifest was checked again on the live address (below).
- Pushing the `gh-pages` branch did not turn GitHub Pages on by itself (`has_pages` stayed false and the address returned 404). The Pages API needs repository admin rights, which a workflow `GITHUB_TOKEN` does not have, so a one-time setup workflow could not create the site and was removed. The repository owner then enabled Pages in the repository settings: Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages`, folder: `/(root)`.
- **Live check on 2026-12-16 (after Pages was enabled):**
  - `https://elmersprofile-bit.github.io/Emanotes-/` returns HTTP 200; the repository reports `has_pages: true`.
  - Every root-relative reference in `index.html` (9 scripts, 1 stylesheet, icons, manifest) starts with `/Emanotes-/` and returns HTTP 200 (15 references).
  - `manifest.webmanifest` returns HTTP 200 with `start_url` and `scope` of `/Emanotes-/`; its three icon files return HTTP 200.
  - Chromium on the live address: page title “Emanotes · Discipline OS”; manifest and Apple touch icon links point under `/Emanotes-/`; the welcome dialog opened; “Add a few starter tasks” created 3 tasks; a reload kept them; `localStorage` held `emanotes-local-save-v1`; there were no page errors, no console errors and no failed requests.

## 2026-12-16 — Timeline readability, overlap columns and touch actions

### Why

The timeline drew every block full width, so overlapping blocks covered each other's titles and controls. Blocks shorter than a slot used the wrong height when the slot size was 30 minutes (`Math.max(cellHeight - 2, …)` forced a 15-minute block to a full slot height). The block menu appeared only on hover for mouse and trackpad users, which left iPad and phone users unable to reach block actions from the timeline. Long titles in narrow views and the header at 390px needed safer truncation and wrapping.

### What changed

- **Column packing (`src/lib/timeline-layout.ts`)**: `packTimelineColumns` groups blocks into overlap clusters (blocks that touch start/end are not merged), then places each block in the first free column. Sorting is fixed: start time, longer block first, then id. Every block in a cluster gets the same column count, so columns are equal width.
- **Timeline (`src/components/planner/timeline.tsx`)**:
  - Blocks sit in a column layer after a 64px gutter and use percentage left/width per column with a 4px gap (`COLUMN_GAP`). Two- and three-block overlap chains share the width without overlap.
  - Grid heights are 32px (15-minute slot) and 56px (30-minute slot). Block height is `max(20, (duration / slot) * cellHeight - 2)`, so a 15-minute block is 26–30px even in the 30-minute grid.
  - Layout tiers by duration: `short` (≤15m) is one line with the duration badge shown on hover or focus; `medium` (≤30m) adds a time and energy/tag row; `full` (≥45m) adds priority, tag or project name, and energy. All rows use `min-w-0` and `truncate`; bodies reserve right padding for the controls on desktop and touch.
  - Hour gutter: an opaque `bg-bg` left rail with `z-20` above the grid, 24-hour labels `00:00`–`23:00` positioned at each hour, a subtle right border, solid 1px hour lines, `line/55` half-hour lines and dashed `line/35` quarter-hour lines. Cards start 4px right of the rail, so they never cover labels.
  - Current time: an accent pill with the exact 24-hour time in the gutter (right-aligned, glowing shadow) plus a 10px dot and a 2px accent line across the timeline, all `pointer-events-none` at `z-40`. The header Now button uses the accent colors.
  - Cards: solid `bg-surface-2`, a 4px left bar in the project color (or priority color when there is no project), and states: scheduled, in-progress (accent border, tint overlay, accent dot), completed (muted opacity and strikethrough), dragging (dimmed and ringed) and resizing (ringed).
  - Controls: persistent top-right menu (vertically centered on dense blocks), grip button shown on hover/focus on mouse devices and always on touch devices, and a centered bottom resize pill. Dense 15-minute blocks use 20px buttons and shorter padding. The resize button grows from 10px to 16px tall on touch screens (`touch-none`).
  - Keyboard: Enter or Space on a block body opens the task drawer, and keys inside the inline title input stay there (no misfired focus timer).
- **Touch halo (`src/app/globals.css`)**: added `.touch-halo` and `.touch-halo-sm` under `(pointer: coarse)` so 24px buttons get a 40px hit area and 20px buttons get a 40px hit area.
- **Menu portal (`src/components/planner/planner-menu.tsx`)**: new `portal` prop renders the dropdown in a fixed layer at `document.body`, clamps it inside the viewport, flips above when there is no room below, caps height with internal scroll, and closes on outside pointerdown, Escape, scroll or resize. Item rows have `focus-visible` styling.
- **Planner header (`src/components/planner/planner-view.tsx`)**: header and two rows use `min-w-0` and wrapping; the week strip is a `grid-cols-7` grid with full-width buttons so it cannot overflow at 390px; the pane tabs allow horizontal scroll if needed; content row is `min-w-0`. The week strip stays in the fixed header above the timeline scroll area.

### Verification

- `npm run typecheck` passes (exit 0).
- `npm run build` passes (exit 0) and `NEXT_PUBLIC_BASE_PATH=/Emanotes- npm run build` passes (exit 0).
- Layout helper check with Node (`--experimental-strip-types`): 3-block overlap chain → 2 columns; back-to-back 15-minute blocks → 1 column each; chain reuse → `b` and `c` share column 0/1 with `columnCount` 2 and the next cluster resets; two separate pairs → 2 columns each; input order does not change the result.
- Chromium layout checks with a test backup (3 overlapping blocks at 09:00/09:30/10:00, four back-to-back 15-minute blocks with long titles at 13:00–14:00, one completed 30-minute block, one in-progress block, a project with a color):
  - 1440×900, 1180×820, 820×1180, 390×844: `documentElement.scrollWidth` equals the viewport width, the timeline scroller `scrollWidth` equals `clientWidth`, all blocks and their control buttons stay inside the viewport, and no block body has horizontal overflow.
  - Overlap geometry at 1440×900: the 09:00/09:30/10:00 chain renders as two equal columns (560px each, first card 556px with a 4px gap), with no pairwise rectangle overlap; 10:00 reuses column 0 after 09:00. The four 15-minute blocks are 30px tall at the 15-minute slot and 26px at the 30-minute slot; the 30-minute block is 62px / 54px; 45 minutes is 94px / 82px.
  - 24 hour labels render from `00:00` to `23:00`; the current-time pill sits inside the gutter and the 2px line starts at the gutter edge.
  - Slot toggle: 15-minute and 30-minute modes both keep zero overlaps and zero horizontal overflow; menu buttons sit 3–5px below the block top on desktop.
- Chromium interaction checks (desktop mouse): Edit title via the menu (typed spaces in the input did not trigger the focus timer), Add 15 min then Remove 15 min (60 → 75 → 60 minutes), Space on a focused block opened the task drawer and not focus mode, dragging a 15-minute block down one slot created an overlapping pair rendered in two columns, resizing the completed block from 30 to 45 minutes changed its height from 62 to 94px, dragging a backlog task from the Plan sidebar to the 16:00 row created a block at `top: 2048px`, and dropping a block on the sidebar “Drop here to unschedule” banner removed it and showed the toast. The unschedule drop banner highlights while hovered. No page errors.
- Touch emulation (`Emulation.setTouchEmulationEnabled`, `(pointer: coarse)` and `(hover: none)` true): 15-minute blocks use 20px controls with 40px `::after` halos; a touch 4px outside the visible 20px menu button opened the menu; touch taps ran Add 15 min (120 → 135 minutes, height 254 → 286px) and Edit title; the fixed menu stayed inside the 820×1180 and 390×844 viewports (left 8px on mobile); an empty-grid touch swipe scrolled the timeline 165px with `window.scrollY` at 0; the week strip and tab bar did not move while the timeline scrolled; the current-time block showed the in-progress state. Swiping directly on a block body does not scroll the timeline (blocks are drag surfaces; the drag grip is `touch-none`, the body allows pan but dnd-kit claims the pointer during the swipe).
- Reviewed screenshots at 1440×900 and 390×844: hour gutter and time pill, overlap columns, 15-minute compact rows, completed strikethrough, sticky header and wrapped planner header all render without clipping.
- Published to GitHub Pages: `gh-pages` commit `6148273` (after main commit `afb3342`), built with `NEXT_PUBLIC_BASE_PATH=/Emanotes- npm run build` and `.nojekyll` at the branch root. The live address served the new build after about 45 seconds. Live check: the new chunk `1ihj3bv907dq1.js` loaded, index assets and manifest returned HTTP 200, the hour gutter showed 24 labels from `00:00` to `23:00`, the two starter blocks showed the menu, grip and resize controls, the block menu opened in a fixed layer at the page root with all six items, there was no horizontal overflow at 1440×900, and there were no page errors, console errors or failed requests.
- Not checked: a physical iPad or iPhone, and school Wi-Fi.
- Preview-specific notes: the workspace preview proxy returned 403 for the browser manifest request (same artifact as the previous pass), so manifest errors from that URL were ignored; test data came from a temporary backup file and was removed afterwards.
