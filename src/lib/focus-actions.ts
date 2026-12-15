import { formatTimeOfDay, toDateKey } from "./dates";
import { findNextFreeSlot, getBlockingTasks, isTaskBlocked } from "./selectors";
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
