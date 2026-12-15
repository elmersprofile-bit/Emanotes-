// Core domain types for Emanotes · Discipline OS.
// Every persistent record lives in IndexedDB (see db.ts) and is mirrored in
// the Zustand store (see store.ts).

export type Priority = "P1" | "P2" | "P3" | "P4";
export type EnergyLevel = "deep" | "medium" | "low";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TimerMode = "countdown" | "pomodoro" | "stopwatch";
export type ViewId = "today" | "planner" | "tasks" | "notes" | "habits" | "analytics";
export type AccentId = "emerald" | "sky" | "violet" | "amber" | "rose";
export type WikiKind = "note" | "task" | "project";
export type QuadrantId = "q1" | "q2" | "q3" | "q4";

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
  /** `null` for top-level subtasks. Subtasks can nest without limit. */
  parentId: string | null;
}

export interface RecurrenceRule {
  kind: "daily" | "weekdays" | "everyNDays";
  /** Local time "HH:MM" used as the deadline time of the next instance. */
  timeOfDay: string | null;
  /** Days of week (0 = Sunday … 6 = Saturday) for `weekdays`. */
  weekdays: number[];
  /** For `everyNDays`: days after completion the next instance appears. */
  intervalDays: number;
}

export interface Task {
  id: string;
  title: string;
  /** Rich-text HTML (Tiptap) with optional wiki-links. */
  notes: string;
  estimateMinutes: number;
  actualMinutes: number;
  /** Hard deadline as an ISO timestamp. */
  deadline: string | null;
  priority: Priority;
  energy: EnergyLevel;
  tags: string[];
  projectId: string | null;
  /** Flat list with parentId links (unlimited nesting). */
  subtasks: SubTask[];
  /** Task ids that must be done before this task can start. */
  blockedBy: string[];
  recurrence: RecurrenceRule | null;
  status: TaskStatus;
  completedAt: string | null;
  completedOnTime: boolean | null;
  /** actualMinutes - estimateMinutes, recorded at completion. */
  varianceMinutes: number | null;
  /** Next recurring instance created when this task completed. */
  spawnedTaskId: string | null;
  createdAt: string;
  updatedAt: string;
  /** Manual backlog ordering (lower comes first). */
  order: number;
}

export interface TimeBlock {
  id: string;
  taskId: string;
  /** Local date key "YYYY-MM-DD". */
  date: string;
  /** Minutes from midnight, e.g. 540 = 09:00. */
  startMinutes: number;
  durationMinutes: number;
  createdAt: string;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitle: string;
  /** Local date key of the session end. */
  date: string;
  mode: TimerMode;
  startedAt: string;
  endedAt: string;
  /** Target length for countdown / pomodoro work phases. */
  plannedMinutes: number;
  focusMinutes: number;
  /** True when the timer ran to its target (countdown or pomodoro work). */
  completed: boolean;
}

export interface Habit {
  id: string;
  name: string;
  color: string;
  /** Days of week the habit is expected (0 = Sunday … 6 = Saturday). */
  schedule: number[];
  createdAt: string;
  archived: boolean;
}

export interface HabitCheck {
  /** `${habitId}:${date}` */
  id: string;
  habitId: string;
  date: string;
  createdAt: string;
}

export interface ScratchpadItem {
  id: string;
  text: string;
  createdAt: string;
  triaged: boolean;
}

export interface DailyLog {
  /** Primary key: local date "YYYY-MM-DD". */
  date: string;
  completedTaskIds: string[];
  missedTaskIds: string[];
  /** Up to three "Non-Negotiable" tasks picked in the morning ritual. */
  topThree: string[];
  morningPlanDone: boolean;
  eveningShutdownDone: boolean;
  reflection: string;
  actualHoursWorked: number | null;
  scratchpad: ScratchpadItem[];
  updatedAt: string;
}

export interface Note {
  id: string;
  title: string;
  /** Rich-text HTML (Tiptap), may contain wiki-link nodes. */
  content: string;
  tags: string[];
  projectId: string | null;
  isDaily: boolean;
  /** For daily journal notes: the date key they describe. */
  journalDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  description: string;
  /** Attached rich-text document (HTML). */
  doc: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  /** Waking window start (minutes from midnight). */
  dayStartMinutes: number;
  /** Waking window end (minutes from midnight). */
  dayEndMinutes: number;
  slotMinutes: 15 | 30;
  pomodoroWorkMinutes: number;
  pomodoroBreakMinutes: number;
  /** Accent color theme for the interface. */
  accent: AccentId;
  /** True after the user finishes or skips the welcome guide. */
  onboarded: boolean;
  /** True when the user hides the "Get started" checklist on Today. */
  checklistDismissed: boolean;
}

export interface WikiTarget {
  id: string;
  label: string;
  kind: WikiKind;
}

export interface ParsedTaskDraft {
  title: string;
  priority: Priority;
  tags: string[];
  estimateMinutes: number | null;
  deadline: string | null;
  energy: EnergyLevel | null;
}

export type TaskInput = Partial<
  Pick<
    Task,
    | "notes"
    | "estimateMinutes"
    | "actualMinutes"
    | "deadline"
    | "priority"
    | "energy"
    | "tags"
    | "projectId"
    | "subtasks"
    | "blockedBy"
    | "recurrence"
    | "status"
  >
> & { title: string };

export interface NewNoteInput {
  title?: string;
  content?: string;
  tags?: string[];
  projectId?: string | null;
  isDaily?: boolean;
  journalDate?: string | null;
}

export interface BacklinkSource {
  id: string;
  title: string;
  kind: WikiKind;
}
