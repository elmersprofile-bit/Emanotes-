# Emanotes

Emanotes is a local-first workspace for discipline, tasks, time-blocking, and knowledge management. It combines a daily dashboard, a task engine, a time-blocking planner, a focus timer, rituals, habits, linked notes, and analytics in one app.

The detailed project documents live in `mds/`: [README](README.md), [SPEC](SPEC.md), and [devlog](devlog.md). The repository root holds [Delog.md](../Delog.md) (a short development log) and [AUTOPILOT_LOG.md](../AUTOPILOT_LOG.md) (an autonomous work tracker).

## Features

- **Welcome guide and onboarding**: a one-screen welcome for first-time users, optional starter tasks (with a small sample day), and a short "Get started" checklist on Today that hides itself when done.
- **Simple by default**: advanced filters, planner extras and task dependencies stay tucked behind toggles until you need them. Empty sections stay out of the way.
- **Today dashboard**: greeting, quick capture with a plain-language hint, discipline ring, top 3 non-negotiables, today's schedule, habits, suggested focus task, deadlines, and a journal shortcut.
- **Task engine**: subtasks, dependencies, recurrence, tags, energy, and the Eisenhower matrix view. Drag a task by its grip from one quadrant to another to reprioritize it: priority follows the quadrant, and a deadline moves only when the urgency must change (to 24 hours from now for urgent quadrants or 72 hours from now for non-urgent ones).
- **Kanban board**: drag tasks between `To do`, `In progress`, and `Done`; dependencies are checked before completion.
- **Quick add parsing**: natural-language input such as `Write report !p1 #work 90m due tomorrow 5pm ~deep`, with a live preview.
- **Planner**: backlog and daily timeline with drag-to-schedule, resize, capacity meter, deadline badges, week day strip, jump-to-now, and one-click **Auto-plan day**. The timeline has an hour gutter (`00:00`–`23:00`), solid hour lines with dashed sub-hour lines, and a glowing current-time pill and line on today.
- **Planner tree**: a tabbed sidebar (Tree, Backlog, Due) with a navigable project → task → subtask tree built for keyboard and touch. Add tasks with quick add, edit titles inline, add subtasks, and use each node's three-dot menu to edit, open, schedule, focus, complete, or delete. Drag tasks onto timeline slots or week days.
- **Planner flow**: a full-canvas flowchart of the plan. A day root node branches to projects, tasks, and nested subtasks with curved connectors and arrowheads. Drag cards with a mouse or a finger to arrange them (positions are saved on the device), drag empty space to pan, pinch with two fingers (or Ctrl + wheel on a trackpad) to zoom around the pointer, and collapse branches from the node edge. Each node has the three-dot menu to edit the title inline, add subtasks, schedule, focus, complete, or delete, plus a quick add box at the top of the canvas. Node menus stay full size at any zoom level.
- **Planner panes**: Plan (sidebar plus timeline), Timeline (timeline only), and Flow (flowchart canvas), switched from tabs under the planner header on every screen size.
- **Timeline blocks**: overlapping blocks split into equal-width columns with a small gap so none hides another. Blocks use a single-line layout for 15 minutes (duration badge on hover or focus), a title plus time row for 30 minutes, and a full layout (priority, tag or project, energy) from 45 minutes. Each block shows a bottom resize pill, a drag grip and a persistent three-dot menu (fixed to the screen so it is never clipped, with 40px touch targets on touch screens) to edit the title inline, open details, start focus, add or remove one timeline slot (15 or 30 minutes, matching the slot size in Settings), or unschedule. Drag blocks to move them, resize from the bottom, drop them on a week day, or drop them on the sidebar to move them back to the backlog.
- **Focus timer**: countdown, Pomodoro, and Flowtime modes with overlay, HUD, scratchpad, and variance logging.
- **Rituals**: morning and evening planning wizards.
- **Habits**: daily tracking, streaks, heatmaps, weekly stats, and a last-7-days quick check row.
- **Discipline score**: daily score built from tasks, time blocks, habits, and deadlines, plus a 12-week consistency heatmap.
- **Notes**: rich-text editor with `[[` wiki-links, backlinks, word count, and auto daily journal.
- **Command palette**: search tasks, notes, and projects; create tasks; run commands; and jump to views.
- **Themes**: clean flat dark design with five accent themes (Emerald, Sky, Violet, Amber, Rose).
- **Saved on your device**: a device profile (name, browser, screen, device ID, last visit) is saved with your workspace. Work is stored in IndexedDB, a local safety copy restores it if the browser drops the database, and a running focus timer survives reloads. Settings shows the device and the last save time.
- **iPad and installable app**: web app manifest, home-screen icon, standalone display, 16px form fields on touch screens so iPadOS does not zoom, touch-sized controls and larger hit areas, finger drag for planner tasks, timeline blocks and board cards, pan and pinch zoom on the flowchart, and tablet layouts for the planner, task board and notes.
- **Backup**: export and import all local data as a JSON file from Settings. Import checks the file first: damaged files, non-JSON files and files that are not Emanotes backups are rejected with a clear message and current data stays intact; missing optional fields in older backups are filled with safe defaults.
- **Keyboard shortcuts**: `N` new task, `Space` toggle timer, `S` schedule, `T` today, `1`–`6` switch views, `?` shortcuts sheet. Press `?` in the app for the full list.
- **Local-first storage**: all data stays on the device in IndexedDB (Dexie) with a localStorage safety copy. No backend or account is needed.

## Tech stack

- Next.js (App Router, static export) + TypeScript
- Tailwind CSS + Radix UI
- Zustand + Dexie (IndexedDB)
- `@dnd-kit/core` for drag and drop
- Tiptap for the editor
- Recharts for charts
- Optional Weglot language switcher and Superlog instrumentation

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Build

```bash
npm run build
```

The static site is written to `out/`.

To build for GitHub Pages, where the site lives under the repository name, set the base path:

```bash
NEXT_PUBLIC_BASE_PATH=/Emanotes- npm run build
```

The `gh-pages` branch holds that build with a `.nojekyll` file at its root. GitHub Pages is enabled on it: repository Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages`, folder `/(root)`.

## Status

The live app is hosted at https://elmersprofile-bit.github.io/Emanotes-/ (GitHub Pages, enabled on the `gh-pages` branch and checked live on 2026-12-16). The original Freebuff Sites address, https://emanotes-wsme1b.freebuff.site, stays as a mirror; the shared `freebuff.site` root is flagged by Google Safe Browsing, so school filters may block it. Data is stored per web address, so use export and import (Settings) to move work from one address to the other.
