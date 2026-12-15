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
