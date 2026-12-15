import { dateKeyOf, fromDateKey } from "./dates";
import type {
  DailyLog,
  FocusSession,
  Settings,
  Task,
  TimeBlock,
} from "./types";

export function defaultDailyLog(date: string): DailyLog {
  return {
    date,
    completedTaskIds: [],
    missedTaskIds: [],
    topThree: [],
    morningPlanDone: false,
    eveningShutdownDone: false,
    reflection: "",
    actualHoursWorked: null,
    scratchpad: [],
    updatedAt: "",
  };
}

/** Returns the stored log for a date or a fresh default (never throws). */
export function findDailyLog(logs: DailyLog[], date: string): DailyLog {
  return logs.find((l) => l.date === date) ?? defaultDailyLog(date);
}

/** Blocking tasks that are still open. */
export function getBlockingTasks(task: Task, tasks: Task[]): Task[] {
  if (task.blockedBy.length === 0) return [];
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return task.blockedBy
    .map((id) => byId.get(id))
    .filter((t): t is Task => Boolean(t) && t!.status !== "done");
}

/** A task cannot start (or complete) while a dependency is open. */
export function isTaskBlocked(task: Task, tasks: Task[]): boolean {
  return getBlockingTasks(task, tasks).length > 0;
}

export function getDependents(taskId: string, tasks: Task[]): Task[] {
  return tasks.filter((t) => t.blockedBy.includes(taskId));
}

/** Used to prevent dependency cycles when editing blockedBy. */
export function getTransitiveBlockers(taskId: string, tasks: Task[]): Set<string> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const result = new Set<string>();
  const queue = [taskId];
  while (queue.length > 0) {
    const current = queue.shift() as string;
    const task = byId.get(current);
    if (!task) continue;
    for (const blockerId of task.blockedBy) {
      if (!result.has(blockerId)) {
        result.add(blockerId);
        queue.push(blockerId);
      }
    }
  }
  return result;
}

/** Remaining estimated work in minutes (never below zero). */
export function getRemainingMinutes(task: Task): number {
  return Math.max(0, Math.round(task.estimateMinutes - task.actualMinutes));
}

/** True when open work does not fit before the hard deadline. */
export function isTaskAtRisk(task: Task, now: Date): boolean {
  if (task.status === "done" || !task.deadline) return false;
  const deadline = new Date(task.deadline).getTime();
  if (Number.isNaN(deadline)) return false;
  const remainingMinutes = getRemainingMinutes(task);
  const minutesLeft = (deadline - now.getTime()) / 60000;
  if (minutesLeft <= 0) return true;
  return remainingMinutes > minutesLeft;
}

export function getBlocksOnDate(blocks: TimeBlock[], date: string): TimeBlock[] {
  return blocks
    .filter((b) => b.date === date)
    .sort((a, b) => a.startMinutes - b.startMinutes);
}

export function getBlockForTask(blocks: TimeBlock[], taskId: string, date?: string): TimeBlock | undefined {
  return blocks.find((b) => b.taskId === taskId && (date === undefined || b.date === date));
}

/** Open tasks that are not yet placed on the given day's timeline, in manual order. */
export function getBacklogTasks(tasks: Task[], blocks: TimeBlock[], date: string): Task[] {
  const scheduledIds = new Set(blocks.filter((b) => b.date === date).map((b) => b.taskId));
  return tasks
    .filter((t) => t.status !== "done" && !scheduledIds.has(t.id))
    .sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

/** Open tasks with a deadline (overdue first, then soonest). */
export function getUpcomingDeadlineTasks(
  tasks: Task[],
  now: Date,
  horizonDays = 7,
): Task[] {
  const horizon = now.getTime() + horizonDays * 86400000;
  return tasks
    .filter((t) => {
      if (t.status === "done" || !t.deadline) return false;
      const time = new Date(t.deadline).getTime();
      if (Number.isNaN(time)) return false;
      return time <= horizon; // includes overdue
    })
    .sort(
      (a, b) =>
        new Date(a.deadline as string).getTime() - new Date(b.deadline as string).getTime(),
    );
}

/** First gap on `date` that fits `durationMinutes`, aligned to the slot size. */
export function findNextFreeSlot(
  blocks: TimeBlock[],
  date: string,
  durationMinutes: number,
  settings: Settings,
  nowMinutes: number | null = null,
): number | null {
  const slot = settings.slotMinutes;
  const duration = Math.max(slot, Math.ceil(durationMinutes / slot) * slot);
  const dayStart = Math.ceil(settings.dayStartMinutes / slot) * slot;
  const dayEnd = Math.floor(settings.dayEndMinutes / slot) * slot;

  let start = Math.max(
    dayStart,
    nowMinutes !== null ? Math.ceil(nowMinutes / slot) * slot : dayStart,
  );

  const busy = blocks
    .filter((b) => b.date === date)
    .map((b) => ({ start: b.startMinutes, end: b.startMinutes + b.durationMinutes }))
    .sort((a, b) => a.start - b.start);

  for (let guard = 0; guard < 200; guard += 1) {
    if (start + duration > dayEnd) return null;
    const conflict = busy.find((b) => start < b.end && start + duration > b.start);
    if (!conflict) return start;
    start = Math.ceil(conflict.end / slot) * slot;
  }
  return null;
}

export function getFocusMinutesOnDate(sessions: FocusSession[], date: string): number {
  return sessions
    .filter((s) => s.date === date)
    .reduce((sum, s) => sum + s.focusMinutes, 0);
}

export function getPlannedMinutesOnDate(blocks: TimeBlock[], date: string): number {
  return blocks.filter((b) => b.date === date).reduce((sum, b) => sum + b.durationMinutes, 0);
}

/** Tasks scheduled on or completed on a date (used by rituals and journal). */
export function getTasksTouchedOnDate(
  tasks: Task[],
  blocks: TimeBlock[],
  date: string,
): { scheduled: Task[]; completed: Task[] } {
  const taskIds = new Set(blocks.filter((b) => b.date === date).map((b) => b.taskId));
  const scheduled = tasks.filter((t) => taskIds.has(t.id));
  const completed = tasks.filter(
    (t) => t.status === "done" && dateKeyOf(t.completedAt) === date,
  );
  return { scheduled, completed };
}

/** Unfinished tasks that were planned for a date (carried into the morning ritual). */
export function getUnfinishedFromDate(
  tasks: Task[],
  blocks: TimeBlock[],
  date: string,
): Task[] {
  const ids = new Set(blocks.filter((b) => b.date === date).map((b) => b.taskId));
  return tasks.filter((t) => ids.has(t.id) && t.status !== "done");
}

export function startOfDate(date: string): Date {
  return fromDateKey(date);
}
