import { create } from "zustand";
import { toDateKey } from "./dates";
import { isTaskBlocked } from "./selectors";
import { useAppStore } from "./store";
import type { FocusSession, TimerMode } from "./types";
import { round1, uid } from "./utils";

const TIMER_KEY = "emanotes-timer-v1";

export type TimerStatus = "idle" | "running" | "paused";
export type TimerPhase = "work" | "break";

export interface TimerState {
  mode: TimerMode;
  status: TimerStatus;
  phase: TimerPhase;
  taskId: string | null;
  /** Epoch ms when the current running segment started. */
  startedAt: number | null;
  /** Milliseconds accumulated before the current running segment. */
  accumulatedMs: number;
  /** Target for countdown / pomodoro segments. 0 = untimed (stopwatch). */
  targetMs: number;
  /** Completed pomodoro work cycles in the current run. */
  cycle: number;
  finishing: boolean;

  /** Returns false when the task is missing, done, or blocked. */
  start: (taskId: string, requestedMode?: TimerMode) => boolean;
  pause: () => void;
  resume: () => void;
  /** Stop and log elapsed work; resets the timer. Returns minutes logged. */
  stop: () => Promise<number>;
  /** Called by the ticker; completes a phase when the target is reached. */
  tick: () => Promise<void>;
  reset: () => void;
  /** Internal: completes the current countdown / pomodoro phase. */
  _finishPhase: (now: number) => Promise<void>;
}

export function getElapsedMs(
  t: Pick<TimerState, "status" | "startedAt" | "accumulatedMs">,
  now: number,
): number {
  return (
    t.accumulatedMs +
    (t.status === "running" && t.startedAt !== null ? Math.max(0, now - t.startedAt) : 0)
  );
}

const IDLE_STATE = {
  mode: "countdown" as TimerMode,
  status: "idle" as TimerStatus,
  phase: "work" as TimerPhase,
  taskId: null as string | null,
  startedAt: null as number | null,
  accumulatedMs: 0,
  targetMs: 0,
  cycle: 0,
  finishing: false,
};

async function logFocus(
  taskId: string,
  minutes: number,
  meta: {
    mode: TimerMode;
    plannedMinutes: number;
    completed: boolean;
    startedAtMs: number;
  },
): Promise<void> {
  if (minutes <= 0) return;
  const now = Date.now();
  const app = useAppStore.getState();
  const task = app.tasks.find((t) => t.id === taskId);
  const session: FocusSession = {
    id: uid(),
    taskId,
    taskTitle: task?.title ?? "Focus session",
    date: toDateKey(new Date(now)),
    mode: meta.mode,
    startedAt: new Date(meta.startedAtMs).toISOString(),
    endedAt: new Date(now).toISOString(),
    plannedMinutes: round1(meta.plannedMinutes),
    focusMinutes: round1(minutes),
    completed: meta.completed,
  };
  await app.recordFocusSession(session, round1(minutes));
}

export const useTimerStore = create<TimerState>()((set, get) => ({
  ...IDLE_STATE,

  start: (taskId, requestedMode) => {
    const app = useAppStore.getState();
    const task = app.tasks.find((t) => t.id === taskId);
    if (!task || task.status === "done") return false;
    if (isTaskBlocked(task, app.tasks)) return false;

    const mode: TimerMode = requestedMode ?? "countdown";
    const settings = app.settings;
    let targetMs = 0;

    if (mode === "pomodoro") {
      targetMs = Math.max(1, settings.pomodoroWorkMinutes) * 60000;
    } else if (mode === "countdown") {
      const remaining = task.estimateMinutes - task.actualMinutes;
      const minutes = remaining >= 1 ? Math.ceil(remaining) : Math.max(1, task.estimateMinutes);
      targetMs = minutes * 60000;
    }

    set({
      mode,
      status: "running",
      phase: "work",
      taskId,
      startedAt: Date.now(),
      accumulatedMs: 0,
      targetMs,
      cycle: 0,
      finishing: false,
    });
    return true;
  },

  pause: () => {
    const state = get();
    if (state.status !== "running") return;
    const now = Date.now();
    const accumulated =
      state.accumulatedMs + (state.startedAt !== null ? Math.max(0, now - state.startedAt) : 0);
    set({ status: "paused", startedAt: null, accumulatedMs: accumulated });
  },

  resume: () => {
    const state = get();
    if (state.status !== "paused") return;
    set({ status: "running", startedAt: Date.now() });
  },

  stop: async () => {
    const state = get();
    const now = Date.now();
    const elapsed = getElapsedMs(state, now);
    const { status, mode, phase, taskId, targetMs } = state;

    let focusMs = 0;
    if (taskId && status !== "idle" && phase === "work") {
      focusMs = targetMs > 0 ? Math.min(elapsed, targetMs) : elapsed;
    }
    // During a pomodoro break the work segment was already logged.
    set({ ...IDLE_STATE });

    if (taskId && focusMs > 0) {
      const minutes = round1(focusMs / 60000);
      if (minutes > 0) {
        await logFocus(taskId, minutes, {
          mode,
          plannedMinutes: targetMs > 0 ? targetMs / 60000 : minutes,
          completed: false,
          startedAtMs: now - focusMs,
        });
        return minutes;
      }
    }
    return 0;
  },

  tick: async () => {
    const state = get();
    if (state.status !== "running" || state.finishing) return;
    if (state.targetMs <= 0) return;
    const now = Date.now();
    const elapsed = getElapsedMs(state, now);
    if (elapsed < state.targetMs) return;

    set({ finishing: true });
    try {
      await get()._finishPhase(now);
    } finally {
      set({ finishing: false });
    }
  },

  reset: () => set({ ...IDLE_STATE }),

  _finishPhase: async (now) => {
    const state = get();
    const app = useAppStore.getState();
    const { mode, phase, taskId, targetMs } = state;

    if (mode === "pomodoro" && phase === "work") {
      const workMs = targetMs;
      const minutes = round1(workMs / 60000);
      const breakMs = Math.max(1, app.settings.pomodoroBreakMinutes) * 60000;
      // Move to the break first so the ticker cannot trigger twice.
      set({
        phase: "break",
        status: "running",
        accumulatedMs: 0,
        startedAt: now,
        targetMs: breakMs,
        cycle: state.cycle + 1,
      });
      if (taskId && minutes > 0) {
        await logFocus(taskId, minutes, {
          mode,
          plannedMinutes: workMs / 60000,
          completed: true,
          startedAtMs: now - workMs,
        });
      }
      return;
    }

    if (mode === "pomodoro" && phase === "break") {
      const workMs = Math.max(1, app.settings.pomodoroWorkMinutes) * 60000;
      set({
        phase: "work",
        status: "running",
        accumulatedMs: 0,
        startedAt: now,
        targetMs: workMs,
      });
      return;
    }

    if (mode === "countdown") {
      const minutes = round1(targetMs / 60000);
      set({
        status: "idle",
        accumulatedMs: 0,
        startedAt: null,
        targetMs: 0,
      });
      if (taskId && minutes > 0) {
        await logFocus(taskId, minutes, {
          mode,
          plannedMinutes: targetMs / 60000,
          completed: true,
          startedAtMs: now - targetMs,
        });
      }
    }
  },
}));

/** Restart the timer for a task after a finished countdown. */
export function restartTimer(taskId: string, mode?: TimerMode): boolean {
  useTimerStore.getState().reset();
  return useTimerStore.getState().start(taskId, mode);
}

// Keep a running or paused focus timer across page reloads and device sleep.
interface SavedTimer {
  mode: TimerMode;
  status: "running" | "paused";
  phase: TimerPhase;
  taskId: string;
  startedAt: number | null;
  accumulatedMs: number;
  targetMs: number;
  cycle: number;
}

function persistTimer(state: TimerState): void {
  if (typeof window === "undefined") return;
  try {
    if (state.status === "idle" || !state.taskId) {
      window.localStorage.removeItem(TIMER_KEY);
      return;
    }
    const snapshot: SavedTimer = {
      mode: state.mode,
      status: state.status,
      phase: state.phase,
      taskId: state.taskId,
      startedAt: state.startedAt,
      accumulatedMs: state.accumulatedMs,
      targetMs: state.targetMs,
      cycle: state.cycle,
    };
    window.localStorage.setItem(TIMER_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage blocked: the timer still runs for this visit.
  }
}

/** Bring back a focus timer that was running or paused before the page closed. */
export function restoreTimer(): void {
  if (typeof window === "undefined") return;
  const current = useTimerStore.getState();
  if (current.status !== "idle") return;
  try {
    const raw = window.localStorage.getItem(TIMER_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<SavedTimer> | null;
    if (
      !saved ||
      typeof saved.taskId !== "string" ||
      (saved.status !== "running" && saved.status !== "paused")
    ) {
      window.localStorage.removeItem(TIMER_KEY);
      return;
    }
    const app = useAppStore.getState();
    const task = app.tasks.find((t) => t.id === saved.taskId);
    if (!task || task.status === "done") {
      window.localStorage.removeItem(TIMER_KEY);
      return;
    }
    useTimerStore.setState({
      mode: saved.mode === "pomodoro" || saved.mode === "stopwatch" ? saved.mode : "countdown",
      status: saved.status,
      phase: saved.phase === "break" ? "break" : "work",
      taskId: saved.taskId,
      startedAt:
        saved.status === "running"
          ? typeof saved.startedAt === "number"
            ? saved.startedAt
            : Date.now()
          : null,
      accumulatedMs: typeof saved.accumulatedMs === "number" ? saved.accumulatedMs : 0,
      targetMs: typeof saved.targetMs === "number" ? saved.targetMs : 0,
      cycle: typeof saved.cycle === "number" ? saved.cycle : 0,
      finishing: false,
    });
  } catch {
    try {
      window.localStorage.removeItem(TIMER_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
}

useTimerStore.subscribe((state, prev) => {
  const changed =
    state.mode !== prev.mode ||
    state.status !== prev.status ||
    state.phase !== prev.phase ||
    state.taskId !== prev.taskId ||
    state.startedAt !== prev.startedAt ||
    state.accumulatedMs !== prev.accumulatedMs ||
    state.targetMs !== prev.targetMs ||
    state.cycle !== prev.cycle;
  if (changed) persistTimer(state);
});

