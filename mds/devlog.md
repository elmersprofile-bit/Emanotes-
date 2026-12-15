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
- **Edit in place**: choose "Edit title" from the three-dot menu, double-click a title, or press F2. Enter or blur saves, Escape cancels. Titles can wrap to two lines.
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

