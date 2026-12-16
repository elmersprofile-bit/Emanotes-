import type { Priority, QuadrantId, Task } from "./types";

const HOUR_MS = 3600000;

export interface QuadrantMove {
  patch: Partial<Task>;
  /** True when the deadline was changed to make the task fit the quadrant. */
  deadlineMoved: boolean;
  /** The deadline after the move (null when the task has none). */
  deadline: string | null;
}

function shiftDeadline(now: Date, hours: number): string {
  const date = new Date(now.getTime() + hours * HOUR_MS);
  date.setSeconds(0, 0);
  return date.toISOString();
}

/**
 * Patch that moves a task into the chosen Eisenhower quadrant.
 *
 * Importance follows priority (P1 and P2 are important). Urgency follows the
 * deadline (within 48 hours or overdue) or P1 with no deadline.
 *
 * Priority is set from the quadrant: q1 → P1, q2 → P2, q3 → P3, q4 → P4.
 * When the deadline keeps the task out of the target quadrant, it is moved:
 *  - urgent quadrants without a deadline inside 48 hours → 24 hours from now
 *  - not-urgent quadrants with a deadline inside 48 hours → 72 hours from now
 * Deadlines that already fit the quadrant are left unchanged.
 */
export function getQuadrantMovePatch(
  task: Task,
  target: QuadrantId,
  now: Date,
): QuadrantMove {
  const priority: Priority =
    target === "q1" ? "P1" : target === "q2" ? "P2" : target === "q3" ? "P3" : "P4";
  const wantsUrgent = target === "q1" || target === "q3";

  const deadlineMs = task.deadline ? new Date(task.deadline).getTime() : null;
  const validDeadline = deadlineMs !== null && !Number.isNaN(deadlineMs);
  const within48 = validDeadline && deadlineMs - now.getTime() <= 48 * HOUR_MS;

  let nextDeadline: string | null = task.deadline;
  let deadlineMoved = false;

  if (wantsUrgent) {
    // P1 without a deadline already counts as urgent, so keep it without one.
    const alreadyUrgent = priority === "P1" && !task.deadline;
    if (!alreadyUrgent && !within48) {
      nextDeadline = shiftDeadline(now, 24);
      deadlineMoved = true;
    }
  } else if (within48) {
    nextDeadline = shiftDeadline(now, 72);
    deadlineMoved = true;
  }

  const patch: Partial<Task> = { priority };
  if (deadlineMoved) patch.deadline = nextDeadline;

  return { patch, deadlineMoved, deadline: nextDeadline };
}
