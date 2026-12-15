import { hhmmToMinutes } from "./dates";
import type { RecurrenceRule, Task } from "./types";
import { uid } from "./utils";

/**
 * Compute the deadline of the next occurrence of a recurring task.
 * - daily: next day at timeOfDay (or no deadline if no time set).
 * - weekdays: next matching weekday at timeOfDay.
 * - everyNDays: `intervalDays` after the completion date at timeOfDay.
 */
export function computeNextOccurrence(
  rule: RecurrenceRule,
  completedAt: Date,
): { deadline: string | null; dateKey: string } {
  const next = new Date(completedAt.getFullYear(), completedAt.getMonth(), completedAt.getDate());
  let daysAhead = 1;

  if (rule.kind === "everyNDays") {
    daysAhead = Math.max(1, Math.round(rule.intervalDays || 1));
  } else if (rule.kind === "weekdays") {
    const days = rule.weekdays.length > 0 ? rule.weekdays : [1, 2, 3, 4, 5];
    daysAhead = 1;
    for (let i = 0; i < 7; i += 1) {
      if (days.includes((next.getDay() + daysAhead) % 7)) break;
      daysAhead += 1;
    }
  } else {
    daysAhead = 1;
  }

  next.setDate(next.getDate() + daysAhead);

  let deadline: string | null = null;
  if (rule.timeOfDay) {
    const mins = hhmmToMinutes(rule.timeOfDay);
    next.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
    deadline = next.toISOString();
  }

  const y = next.getFullYear();
  const m = String(next.getMonth() + 1).padStart(2, "0");
  const d = String(next.getDate()).padStart(2, "0");
  return { deadline, dateKey: `${y}-${m}-${d}` };
}

/** Build the fresh, not-done instance that replaces a completed recurring task. */
export function buildNextRecurringTask(
  task: Task,
  completedAt: Date,
  order: number,
): Task | null {
  if (!task.recurrence) return null;
  const { deadline } = computeNextOccurrence(task.recurrence, completedAt);
  const nowIso = new Date().toISOString();
  return {
    ...task,
    id: uid(),
    status: "todo",
    completedAt: null,
    completedOnTime: null,
    varianceMinutes: null,
    actualMinutes: 0,
    subtasks: task.subtasks.map((s) => ({ ...s, id: uid(), done: false })),
    blockedBy: [],
    spawnedTaskId: null,
    deadline,
    notes: task.notes,
    createdAt: nowIso,
    updatedAt: nowIso,
    order,
  };
}

export function describeRecurrence(rule: RecurrenceRule): string {
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const time = rule.timeOfDay ? ` at ${rule.timeOfDay}` : "";
  if (rule.kind === "daily") return `Every day${time}`;
  if (rule.kind === "weekdays") {
    const days =
      rule.weekdays.length > 0
        ? [...rule.weekdays].sort().map((d) => dayNames[d]).join(", ")
        : "Mon–Fri";
    return `Every ${days}${time}`;
  }
  return `Every ${Math.max(1, rule.intervalDays)} day${Math.max(1, rule.intervalDays) === 1 ? "" : "s"} after completion${time}`;
}
