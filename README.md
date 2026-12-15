# Emanotes

Emanotes is a local-first workspace for discipline, tasks, time-blocking, and knowledge management. It combines a task engine, a daily timeline planner, a focus timer, rituals, habits, linked notes, and analytics in one app.

## Features

- **Task engine**: subtasks, dependencies, recurrence, tags, energy, and Eisenhower matrix.
- **Planner**: backlog and daily timeline with drag-to-schedule, resize, capacity meter, and deadline badges.
- **Focus timer**: countdown, Pomodoro, and Flowtime modes with overlay, HUD, scratchpad, and variance logging.
- **Rituals**: morning and evening planning wizards.
- **Habits**: daily tracking with streaks and heatmaps.
- **Discipline score**: daily score built from focus time, task completion, habits, and rituals.
- **Notes**: rich-text editor with `[[` wiki-links, backlinks, and auto daily journal.
- **Command palette**: natural-language task creation (`!p1 #tag 45m due tomorrow`).
- **Keyboard shortcuts**: `N` new task, `Space` toggle timer, `S` open scratchpad, `1`–`5` switch views.
- **Local-first storage**: all data stays in the browser using IndexedDB (Dexie). No backend or account is needed.

## Tech stack

- Next.js (App Router, static export) + TypeScript
- Tailwind CSS + Radix UI
- Zustand + Dexie (IndexedDB)
- `@dnd-kit/core` for drag and drop
- Tiptap for the editor
- Recharts for charts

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

## Status

The live app is hosted at https://emanotes-wsme1b.freebuff.site.
