import { formatTimeOfDay, toDateKey } from "./dates";
import {
  findNextFreeSlot,
  getBacklogTasks,
  getBlockingTasks,
  getPlannedMinutesOnDate,
  isTaskBlocked,
} from "./selectors";
import { useAppStore } from "./store";
import { useTimerStore } from "./timer-store";
import type { TimerMode } from "./types";
import { useUiStore } from "./ui-store";
import { formatMinutes } from "./utils";

/** Start the focus timer for a task and open the focus overlay. */
export function startFocus(taskId: string, mode: TimerMode = "countdown"): boolean {
  const ui = useUiStore.getState();
  const app = useAppStore.getState();
  const task = app.tasks.find((t) => t.id === taskId);
  if (!task) return false;
  if (task.status === "done") {
    ui.showToast("This task is already complete.", "warn");
    return false;
  }
  if (isTaskBlocked(task, app.tasks)) {
    const blockers = getBlockingTasks(task, app.tasks);
    ui.showToast(`Blocked by: ${blockers.map((b) => b.title).join(", ")}`, "warn");
    return false;
  }
  const ok = useTimerStore.getState().start(taskId, mode);
  if (ok) {
    // Close the task drawer so only the distraction-free overlay is on screen.
    ui.closeTask();
    ui.setFocusOpen(true);
    ui.setFocusMinimized(false);
  }
  return ok;
}

/** Schedule a task into the first free slot on a date. */
export async function scheduleTaskAtNextSlot(taskId: string, date: string): Promise<boolean> {
  const ui = useUiStore.getState();
  const app = useAppStore.getState();
  const task = app.tasks.find((t) => t.id === taskId);
  if (!task) return false;
  if (task.status === "done") {
    ui.showToast("Completed tasks do not need a slot.", "warn");
    return false;
  }

  const now = new Date();
  const nowMinutes =
    date === toDateKey(now) ? now.getHours() * 60 + now.getMinutes() : null;

  const slot = findNextFreeSlot(app.blocks, date, task.estimateMinutes, app.settings, nowMinutes);
  if (slot === null) {
    ui.showToast("No free slot fits on this day.", "warn");
    return false;
  }
  await app.scheduleTask(taskId, date, slot);
  ui.showToast(
    `Scheduled “${task.title}” at ${formatTimeOfDay(slot)} (${formatMinutes(task.estimateMinutes)})`,
    "success",
  );
  return true;
}

/**
 * Fill the open gaps of a day with the highest-priority unblocked backlog tasks.
 * Stops when the available waking hours are full or nothing fits anymore.
 * Returns the number of scheduled tasks.
 */
export async function autoPlanDay(date: string): Promise<number> {
  const ui = useUiStore.getState();
  const first = useAppStore.getState();
  const available = Math.max(0, first.settings.dayEndMinutes - first.settings.dayStartMinutes);
  const now = new Date();
  const nowMinutes = date === toDateKey(now) ? now.getHours() * 60 + now.getMinutes() : null;
  const rank: Record<string, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };
  let scheduledCount = 0;

  if (available <= 0) {
    ui.showToast("Set your waking hours in Settings first.", "warn");
    return 0;
  }

  for (let guard = 0; guard < 60; guard += 1) {
    const app = useAppStore.getState();
    const plannedMinutes = getPlannedMinutesOnDate(app.blocks, date);
    if (plannedMinutes >= available) break;

    const backlog = getBacklogTasks(app.tasks, app.blocks, date)
      .filter((task) => !isTaskBlocked(task, app.tasks))
      .sort((a, b) => {
        const byPriority = (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3);
        if (byPriority !== 0) return byPriority;
        const aDeadline = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        const bDeadline = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        if (aDeadline !== bDeadline) return aDeadline - bDeadline;
        return a.order - b.order || a.createdAt.localeCompare(b.createdAt);
      });
    if (backlog.length === 0) break;

    const remainingCapacity = available - plannedMinutes;
    const nextTask = backlog.find((task) => task.estimateMinutes <= remainingCapacity);
    if (!nextTask) break;

    const slot = findNextFreeSlot(
      app.blocks,
      date,
      nextTask.estimateMinutes,
      app.settings,
      nowMinutes,
    );
    if (slot === null) break;

    await app.scheduleTask(nextTask.id, date, slot);
    scheduledCount += 1;
  }

  if (scheduledCount === 0) {
    const backlogLeft = getBacklogTasks(
      useAppStore.getState().tasks,
      useAppStore.getState().blocks,
      date,
    ).length;
    ui.showToast(
      backlogLeft === 0
        ? "No open tasks in the backlog for this day."
        : "Nothing else fits in the remaining waking hours.",
      "warn",
    );
  } else {
    ui.showToast(
      `Auto-planned ${scheduledCount} task${scheduledCount === 1 ? "" : "s"} into free slots.`,
      "success",
    );
  }
  return scheduledCount;
}
