import type {
  AccentId,
  EnergyLevel,
  Priority,
  QuadrantId,
  Task,
  ViewId,
} from "./types";

export const ACCENT_META: Record<
  AccentId,
  { label: string; base: string; strong: string; soft: string }
> = {
  emerald: { label: "Emerald", base: "#34d399", strong: "#10b981", soft: "#34d399" },
  sky: { label: "Sky", base: "#38bdf8", strong: "#0ea5e9", soft: "#38bdf8" },
  violet: { label: "Violet", base: "#a78bfa", strong: "#8b5cf6", soft: "#a78bfa" },
  amber: { label: "Amber", base: "#fbbf24", strong: "#f59e0b", soft: "#fbbf24" },
  rose: { label: "Rose", base: "#fb7185", strong: "#f43f5e", soft: "#fb7185" },
};

export const ACCENTS: AccentId[] = ["emerald", "sky", "violet", "amber", "rose"];

/** Apply an accent theme by overriding the Tailwind theme CSS variables. */
export function applyAccent(accent: AccentId | undefined): void {
  if (typeof document === "undefined") return;
  const meta = ACCENT_META[accent ?? "emerald"] ?? ACCENT_META.emerald;
  document.documentElement.style.setProperty("--color-accent", meta.base);
  document.documentElement.style.setProperty("--color-accent-strong", meta.strong);
  document.documentElement.dataset.accent = accent ?? "emerald";
}

/** "Good morning" style greeting for the current local hour. */
export function greetingForHour(hour: number): string {
  if (hour < 5) return "Late night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export const PRIORITY_META: Record<
  Priority,
  { label: string; short: string; badge: string; dot: string; bar: string; text: string }
> = {
  P1: {
    label: "P1 · Critical",
    short: "P1",
    badge: "border-red-500/40 bg-red-500/15 text-red-300",
    dot: "bg-red-500",
    bar: "bg-red-500",
    text: "text-red-400",
  },
  P2: {
    label: "P2 · High",
    short: "P2",
    badge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    text: "text-amber-400",
  },
  P3: {
    label: "P3 · Medium",
    short: "P3",
    badge: "border-sky-500/40 bg-sky-500/15 text-sky-300",
    dot: "bg-sky-500",
    bar: "bg-sky-500",
    text: "text-sky-400",
  },
  P4: {
    label: "P4 · Low",
    short: "P4",
    badge: "border-zinc-500/40 bg-zinc-500/15 text-zinc-300",
    dot: "bg-zinc-500",
    bar: "bg-zinc-500",
    text: "text-zinc-400",
  },
};

export const PRIORITIES: Priority[] = ["P1", "P2", "P3", "P4"];

export const ENERGY_META: Record<
  EnergyLevel,
  { label: string; short: string; badge: string; bar: string; dot: string }
> = {
  deep: {
    label: "Deep Work",
    short: "Deep",
    badge: "border-violet-500/40 bg-violet-500/15 text-violet-300",
    bar: "bg-violet-500",
    dot: "bg-violet-400",
  },
  medium: {
    label: "Medium",
    short: "Medium",
    badge: "border-teal-500/40 bg-teal-500/15 text-teal-300",
    bar: "bg-teal-500",
    dot: "bg-teal-400",
  },
  low: {
    label: "Low / Admin",
    short: "Admin",
    badge: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
    bar: "bg-zinc-500",
    dot: "bg-zinc-400",
  },
};

export const ENERGIES: EnergyLevel[] = ["deep", "medium", "low"];

export const QUADRANT_META: Record<
  QuadrantId,
  { id: QuadrantId; title: string; subtitle: string; accent: string; bar: string }
> = {
  q1: {
    id: "q1",
    title: "Do first",
    subtitle: "Urgent · Important",
    accent: "border-red-500/40 bg-red-500/5",
    bar: "bg-red-500",
  },
  q2: {
    id: "q2",
    title: "Schedule",
    subtitle: "Not urgent · Important",
    accent: "border-emerald-500/40 bg-emerald-500/5",
    bar: "bg-emerald-500",
  },
  q3: {
    id: "q3",
    title: "Delegate / batch",
    subtitle: "Urgent · Not important",
    accent: "border-amber-500/40 bg-amber-500/5",
    bar: "bg-amber-500",
  },
  q4: {
    id: "q4",
    title: "Drop / later",
    subtitle: "Not urgent · Not important",
    accent: "border-zinc-600/60 bg-zinc-500/5",
    bar: "bg-zinc-500",
  },
};

export const QUADRANT_ORDER: QuadrantId[] = ["q1", "q2", "q3", "q4"];

/**
 * Eisenhower classification:
 *  - Important: P1 or P2
 *  - Urgent: deadline within 48 hours, overdue, or P1 without a deadline
 */
export function quadrantOfTask(task: Task, now: Date = new Date()): QuadrantId {
  const deadlineMs = task.deadline ? new Date(task.deadline).getTime() : null;
  const urgent =
    deadlineMs !== null
      ? deadlineMs - now.getTime() <= 48 * 3600000
      : task.priority === "P1";
  const important = task.priority === "P1" || task.priority === "P2";
  if (urgent && important) return "q1";
  if (!urgent && important) return "q2";
  if (urgent && !important) return "q3";
  return "q4";
}

export const HABIT_COLORS = [
  "#34d399",
  "#60a5fa",
  "#f59e0b",
  "#f472b6",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#facc15",
];

export const PROJECT_COLORS = [
  "#34d399",
  "#60a5fa",
  "#f59e0b",
  "#f472b6",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#94a3b8",
];

export interface ViewMeta {
  id: ViewId;
  label: string;
  /** Compact label for the mobile bottom navigation. */
  shortLabel: string;
  shortcut: string;
  hint: string;
}

export const VIEWS: ViewMeta[] = [
  { id: "today", label: "Today", shortLabel: "Today", shortcut: "1", hint: "Your day at a glance" },
  { id: "planner", label: "Planner", shortLabel: "Planner", shortcut: "2", hint: "Plan your day in blocks" },
  { id: "tasks", label: "Tasks", shortLabel: "Tasks", shortcut: "3", hint: "List, board and matrix" },
  { id: "notes", label: "Notes", shortLabel: "Notes", shortcut: "4", hint: "Your private notes" },
  { id: "habits", label: "Habits", shortLabel: "Habits", shortcut: "5", hint: "Daily habits and streaks" },
  { id: "analytics", label: "Analytics", shortLabel: "Stats", shortcut: "6", hint: "Progress and focus" },
];

export const DAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2d 4h", "3h 05m", "42m", "<1m" for an absolute millisecond span. */
export function formatCountdown(ms: number): string {
  const abs = Math.abs(ms);
  const totalMinutes = Math.floor(abs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days >= 1) return `${days}d ${hours}h`;
  if (hours >= 1) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (totalMinutes >= 1) return `${minutes}m`;
  return "<1m";
}

/** mm:ss (or h:mm:ss) for timer displays. */
export function formatClockMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
