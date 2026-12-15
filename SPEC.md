Act as a Senior Full-Stack Software Engineer and UI/UX Architect. Build an ultra-comprehensive, high-performance **Discipline, Task, Time-Blocking, and Knowledge Management System** (similar to a fusion of Notion, Sunsama, Akiflow, and Obsidian). 

### 1. Tech Stack & Architecture
* **Frontend:** React (Next.js App Router) with TypeScript, Tailwind CSS, and Shadcn/UI (or Radix UI) for accessible, high-density, keyboard-first components.
* **State & Local-First Sync:** Zustand or Redux Toolkit paired with IndexedDB (via Dexie.js) or SQLite/Prisma + PostgreSQL so the app works offline-first with instant UI updates and zero lag.
* **Drag-and-Drop:** `@dnd-kit/core` for seamless dragging of tasks onto the daily timeline, reordering priorities, and moving tasks across Kanban/Eisenhower quadrants.
* **Rich Text Editor:** Tiptap or BlockNote for a bi-directional, markdown-supported note-taking system.
* **Visualization:** Recharts or Chart.js for discipline analytics, focus streaks, and planned-vs-actual time tracking.

---

### 2. Core Modules & Features

#### A. Master Task Engine & Prioritization
* **Rich Task Attributes:** Title, detailed markdown notes, **Estimated Duration** (in minutes), **Actual Time Spent**, **Hard Deadline** (date + exact time), **Scheduled Time Block**, **Priority Level** (P1–P4), **Energy Level Required** (High/Deep Work, Medium, Low/Admin), and custom tags/projects.
* **Subtasks & Dependencies:** Unlimited nested subtasks and task blocking (Task B cannot be started until Task A is completed).
* **Recurring Discipline Tasks:** Support for complex cron-style recurrences (e.g., "Every weekday at 6:00 AM", "Every 3 days after completion").
* **Auto-Triage & Eisenhower Matrix View:** Filter and view tasks by Urgent/Important quadrants, Deadlines, or Project.

#### B. Daily Time-Blocking & Timeline Planner
* **Split-Screen Daily View:** Left panel shows the prioritized task backlog and overdue/upcoming deadlines; Right panel shows an interactive 24-hour vertical timeline (configurable in 15-minute or 30-minute increments).
* **Drag-to-Schedule:** Dragging a task with a 90-minute estimate onto the 9:00 AM slot automatically blocks 9:00 AM – 10:30 AM. Resizing the block on the calendar dynamically updates the task's estimated duration.
* **Capacity & Realism Meter:** A live progress bar at the top of the day showing `Total Planned Hours / Available Waking Hours` that turns red if the user over-schedules their day.
* **Deadline Countdown & Auto-Warning:** Visual indicators (e.g., pulsing amber/red badges) showing exact time remaining until hard deadlines, highlighting if the remaining estimated work exceeds the time left before the deadline.

#### C. Deep-Work Execution Timer & Focus Mode
* **Multi-Mode Timer Engine:** 
  * **Countdown Mode** (synced directly to the task's estimated duration).
  * **Pomodoro / Custom Intervals** (e.g., 50m work / 10m break).
  * **Stopwatch / Flowtime Mode** (counts up to track how long a task *actually* took).
* **Distraction-Free Focus Overlay:** Clicking "Start Focus" enters a minimalist full-screen or floating Picture-in-Picture HUD displaying *only* the active task, its subtasks, a scratchpad for distracting thoughts (to be triaged later), and the live timer.
* **Planned vs. Actual Variance Logging:** When a task completes, record the variance (e.g., "Estimated: 45m | Actual: 62m") to help the user calibrate future time estimates.

#### D. Discipline & Accountability Suite
* **Daily Morning & Evening Rituals:**
  * *Morning Shutdown/Planning Wizard:* Forces the user to review yesterday’s unfinished tasks, check today's hard deadlines, and lock in their top 3 "Non-Negotiable" tasks.
  * *Evening Shutdown Ritual:* Reviews completed vs. missed tasks, logs actual hours worked, and requires a brief reflection/journal entry before closing the day.
* **Habit & Streak Tracker:** Daily non-negotiable habits integrated directly into the daily checklist with visual heatmaps (GitHub-style contribution graph).
* **Strict Discipline Lock / Accountability Score:** A daily "Discipline Score" (0–100%) calculated from: tasks completed on time, adherence to scheduled time blocks, habit completion, and meeting hard deadlines.

#### E. Bi-Directional Note-Taking & Knowledge Vault
* **Linked Notes:** Every task and project has an attached rich-text document, plus a standalone Notes vault.
* **Wiki-Links & Backlinks:** Typing `[[` links to any other note, project, or task, automatically generating a backlinks panel at the bottom of the linked item.
* **Daily Journal Auto-Generation:** Automatically creates a dated daily note containing that day's completed tasks, focus session logs, and scratchpad notes.

---

### 3. UI/UX & Power-User Requirements
* **Command Palette (`Cmd/Ctrl + K`):** Global quick-capture and navigation modal supporting natural language parsing (e.g., typing `"Write report !p1 #work 90m due tomorrow 5pm"` automatically parses priority, tag, duration, and deadline).
* **Keyboard-First Navigation:** Vim-style or single-key shortcuts for creating tasks (`N`), starting the timer (`Space`), scheduling (`S`), and switching views (`1-5`).
* **Theme:** High-contrast "OLED Dark Mode" default with subtle semantic color-coding for priorities, deadlines, and deep-work blocks.

---

### 4. Implementation Deliverables
Provide the complete, production-ready codebase structured cleanly into:
1. **Database Schema & TypeScript Interfaces** (covering Tasks, TimeBlocks, FocusSessions, Habits, DailyLogs, and Notes).
2. **State Management & Natural Language Parser** (handling duration, deadlines, and priority extraction).
3. **Core UI Components** (The interactive Timeline/Calendar, Task Drawer, Focus Timer HUD, and Markdown Note Editor).
4. **Analytics & Discipline Score Engine** (calculating planned vs. actual accuracy and daily discipline metrics).

Build this step-by-step, starting with the complete data schema, core state logic, and the main Daily Planner + Focus Timer interface without placeholder/stubbed logic.
