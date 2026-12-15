import {
  addDaysKey,
  dateKeyOf,
  fromDateKey,
  toDateKey,
  weekdayOf,
} from "./dates";
import type {
  DailyLog,
  FocusSession,
  Habit,
  HabitCheck,
  Task,
  TimeBlock,
} from "./types";

export interface DisciplineInput {
  tasks: Task[];
  blocks: TimeBlock[];
  habits: Habit[];
  habitChecks: HabitCheck[];
  dailyLog?: DailyLog | null;
}

export interface DisciplineComponent {
  key: string;
  label: string;
  /** Weight in the final score (the weights are re-normalised over available data). */
  weight: number;
  /** 0..1, or null when there is no data for this component on that day. */
  value: number | null;
  detail: string;
}

export interface DisciplineBreakdown {
  date: string;
  /** 0..100 */
  score: number;
  hasData: boolean;
  components: DisciplineComponent[];
}

/**
 * Daily Discipline Score (0–100).
 * Weighted mix of:
 *  - tasks completed on time (30)
 *  - scheduled time blocks executed (25)
 *  - scheduled habits completed (25)
 *  - hard deadlines met (20)
 * Components without data are left out and the weights are re-normalised.
 */
export function computeDiscipline(date: string, input: DisciplineInput): DisciplineBreakdown {
  const { tasks, blocks, habits, habitChecks } = input;
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  // 1) Tasks on time
  const blockTaskIds = new Set(blocks.filter((b) => b.date === date).map((b) => b.taskId));
  const topThree = input.dailyLog?.topThree ?? [];
  const onHook = tasks.filter((t) => {
    if (blockTaskIds.has(t.id)) return true;
    if (dateKeyOf(t.completedAt) === date) return true;
    if (t.deadline && dateKeyOf(t.deadline) === date) return true;
    if (topThree.includes(t.id)) return true;
    return false;
  });
  const doneOnTime = onHook.filter((t) => {
    if (t.status !== "done" || !t.completedAt) return false;
    const completedKey = dateKeyOf(t.completedAt);
    if (!completedKey || completedKey > date) return false;
    if (t.deadline) {
      return new Date(t.completedAt).getTime() <= new Date(t.deadline).getTime();
    }
    return true;
  });
  const taskComponent: DisciplineComponent = {
    key: "tasks",
    label: "Tasks completed on time",
    weight: 30,
    value: onHook.length > 0 ? doneOnTime.length / onHook.length : null,
    detail:
      onHook.length > 0 ? `${doneOnTime.length}/${onHook.length} tasks on time` : "No tasks planned",
  };

  // 2) Time-block adherence
  const dayBlocks = blocks.filter((b) => b.date === date);
  const adhered = dayBlocks.filter((b) => {
    const task = taskById.get(b.taskId);
    if (!task || task.status !== "done") return false;
    const completedKey = dateKeyOf(task.completedAt);
    return completedKey !== null && completedKey <= date;
  });
  const blockComponent: DisciplineComponent = {
    key: "blocks",
    label: "Time blocks executed",
    weight: 25,
    value: dayBlocks.length > 0 ? adhered.length / dayBlocks.length : null,
    detail:
      dayBlocks.length > 0
        ? `${adhered.length}/${dayBlocks.length} blocks completed`
        : "No blocks scheduled",
  };

  // 3) Habits
  const dow = weekdayOf(date);
  const dueHabits = habits.filter(
    (h) =>
      !h.archived &&
      h.schedule.includes(dow) &&
      (dateKeyOf(h.createdAt) ?? "0000-00-00") <= date,
  );
  const checkedIds = new Set(habitChecks.filter((c) => c.date === date).map((c) => c.habitId));
  const habitsDone = dueHabits.filter((h) => checkedIds.has(h.id));
  const habitComponent: DisciplineComponent = {
    key: "habits",
    label: "Habits completed",
    weight: 25,
    value: dueHabits.length > 0 ? habitsDone.length / dueHabits.length : null,
    detail:
      dueHabits.length > 0
        ? `${habitsDone.length}/${dueHabits.length} habits done`
        : "No habits scheduled",
  };

  // 4) Deadlines
  const dueTasks = tasks.filter((t) => t.deadline && dateKeyOf(t.deadline) === date);
  const metDeadlines = dueTasks.filter(
    (t) =>
      t.completedAt &&
      new Date(t.completedAt).getTime() <= new Date(t.deadline as string).getTime(),
  );
  const deadlineComponent: DisciplineComponent = {
    key: "deadlines",
    label: "Hard deadlines met",
    weight: 20,
    value: dueTasks.length > 0 ? metDeadlines.length / dueTasks.length : null,
    detail:
      dueTasks.length > 0
        ? `${metDeadlines.length}/${dueTasks.length} deadlines met`
        : "No deadlines due",
  };

  const components = [taskComponent, blockComponent, habitComponent, deadlineComponent];
  const available = components.filter((c) => c.value !== null);
  const weightSum = available.reduce((sum, c) => sum + c.weight, 0);
  const score =
    weightSum === 0
      ? 0
      : Math.round(
          (available.reduce((sum, c) => sum + c.weight * (c.value as number), 0) / weightSum) *
            100,
        );

  return { date, score, hasData: weightSum > 0, components };
}

/** Consecutive scheduled days a habit was checked (today does not break the streak). */
export function getHabitStreak(habit: Habit, todayKey: string, checks: HabitCheck[]): number {
  const doneDates = new Set(
    checks.filter((c) => c.habitId === habit.id).map((c) => c.date),
  );
  const cursor = fromDateKey(todayKey);

  // If today is scheduled but not yet checked, start from yesterday.
  if (habit.schedule.includes(cursor.getDay()) && !doneDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  const createdKey = dateKeyOf(habit.createdAt) ?? "0000-00-00";
  for (let i = 0; i < 400; i += 1) {
    const key = toDateKey(cursor);
    if (key < createdKey) break;
    if (habit.schedule.includes(cursor.getDay())) {
      if (doneDates.has(key)) streak += 1;
      else break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Longest run of consecutive checked scheduled days for a habit. */
export function getHabitBestStreak(habit: Habit, todayKey: string, checks: HabitCheck[]): number {
  const doneDates = new Set(
    checks.filter((c) => c.habitId === habit.id).map((c) => c.date),
  );
  const createdKey = dateKeyOf(habit.createdAt) ?? todayKey;
  let best = 0;
  let current = 0;
  let key = createdKey;
  let guard = 0;
  while (key <= todayKey && guard < 1000) {
    if (habit.schedule.includes(weekdayOf(key))) {
      if (doneDates.has(key)) {
        current += 1;
        best = Math.max(best, current);
      } else {
        current = 0;
      }
    }
    key = addDaysKey(key, 1);
    guard += 1;
  }
  return best;
}

/** Consecutive days (ending today or yesterday) with at least one focus session. */
export function getFocusStreak(sessions: FocusSession[], todayKey: string): number {
  const focusDates = new Set(
    sessions.filter((s) => s.focusMinutes > 0.05).map((s) => s.date),
  );
  let key = todayKey;
  if (!focusDates.has(key)) key = addDaysKey(key, -1);
  let streak = 0;
  for (let i = 0; i < 1000; i += 1) {
    if (focusDates.has(key)) {
      streak += 1;
      key = addDaysKey(key, -1);
    } else {
      break;
    }
  }
  return streak;
}

export interface AccuracyStats {
  completedCount: number;
  avgErrorPct: number | null;
  accuracyPct: number | null;
  avgVarianceMinutes: number | null;
}

/** How close actual durations are to estimates on completed tasks. */
export function getAccuracyStats(tasks: Task[]): AccuracyStats {
  const done = tasks.filter(
    (t) => t.status === "done" && t.varianceMinutes !== null && t.estimateMinutes > 0,
  );
  if (done.length === 0) {
    return { completedCount: 0, avgErrorPct: null, accuracyPct: null, avgVarianceMinutes: null };
  }
  const errors = done.map(
    (t) => Math.abs(t.varianceMinutes as number) / Math.max(1, t.estimateMinutes),
  );
  const avgError = errors.reduce((sum, e) => sum + e, 0) / errors.length;
  const avgVariance =
    done.reduce((sum, t) => sum + (t.varianceMinutes as number), 0) / done.length;
  return {
    completedCount: done.length,
    avgErrorPct: Math.round(avgError * 100),
    accuracyPct: Math.max(0, Math.min(100, Math.round((1 - avgError) * 100))),
    avgVarianceMinutes: Math.round(avgVariance),
  };
}

export function scoreTone(score: number): { text: string; bg: string; ring: string; label: string } {
  if (score >= 85) {
    return { text: "text-emerald-400", bg: "bg-emerald-500/10", ring: "border-emerald-500/40", label: "Excellent" };
  }
  if (score >= 70) {
    return { text: "text-teal-300", bg: "bg-teal-500/10", ring: "border-teal-500/40", label: "Solid" };
  }
  if (score >= 50) {
    return { text: "text-amber-400", bg: "bg-amber-500/10", ring: "border-amber-500/40", label: "Steady" };
  }
  return { text: "text-rose-300", bg: "bg-rose-500/10", ring: "border-rose-500/40", label: "Building" };
}
