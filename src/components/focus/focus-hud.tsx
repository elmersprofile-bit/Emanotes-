"use client";

import { Maximize2, Pause, Play, Square } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { useAppStore } from "@/lib/store";
import { getElapsedMs, useTimerStore } from "@/lib/timer-store";
import { formatClockMs } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

/** Floating mini timer shown when the focus overlay is minimized. */
export function FocusHud() {
  const focusOpen = useUiStore((s) => s.focusOpen);
  const focusMinimized = useUiStore((s) => s.focusMinimized);
  const setFocusOpen = useUiStore((s) => s.setFocusOpen);
  const setFocusMinimized = useUiStore((s) => s.setFocusMinimized);
  const showToast = useUiStore((s) => s.showToast);
  const tasks = useAppStore((s) => s.tasks);
  const timer = useTimerStore();
  const now = useNow(250);

  if (focusOpen || !focusMinimized || timer.taskId === null) return null;
  const task = tasks.find((t) => t.id === timer.taskId);
  if (!task) return null;

  const elapsed = getElapsedMs(timer, now.getTime());
  const hasTarget = timer.targetMs > 0;
  const finished = timer.status === "idle";
  const remaining = hasTarget ? Math.max(0, timer.targetMs - elapsed) : 0;
  const progress = hasTarget ? Math.min(1, Math.max(0, elapsed / timer.targetMs)) : 0;
  const clockText = formatClockMs(hasTarget ? remaining : elapsed);

  let phaseLabel = "Flowtime";
  if (timer.mode === "countdown") {
    phaseLabel = finished ? "Time’s up" : timer.status === "paused" ? "Paused" : "Countdown";
  } else if (timer.mode === "pomodoro") {
    phaseLabel = timer.phase === "break" ? "Break" : "Deep work";
  }

  const barTone = timer.phase === "break" ? "bg-sky-400" : "bg-accent";

  async function handleStop() {
    const logged = await timer.stop();
    if (logged > 0) {
      showToast(`Focus stopped — logged ${formatMinutes(Math.round(logged))}`, "default");
    }
    setFocusMinimized(false);
    setFocusOpen(false);
  }

  function expand() {
    setFocusOpen(true);
    setFocusMinimized(false);
  }

  return (
    <div
      role="status"
      className="content-anim fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-[80] rounded-2xl border border-line-strong bg-surface/95 p-3.5 shadow-2xl shadow-black/60 backdrop-blur sm:left-auto sm:right-4 sm:w-80 sm:p-4 lg:bottom-4 lg:w-72"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
          {phaseLabel}
        </span>
        <button
          type="button"
          onClick={expand}
          aria-label="Expand focus mode"
          title="Expand focus mode"
          className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted transition hover:bg-surface-3 hover:text-fg sm:h-8 sm:w-8"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-1 truncate text-sm font-semibold text-fg">{task.title}</p>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-mono text-3xl font-semibold tabular-nums text-fg">{clockText}</span>
        <span className="text-[11px] text-muted">
          {timer.mode === "stopwatch"
            ? "Elapsed"
            : timer.mode === "pomodoro"
              ? timer.phase === "break"
                ? "Recharging"
                : "Focus"
              : "Remaining"}
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
        <div
          className={cn("h-full rounded-full transition-[width] duration-300", barTone)}
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      <div className="mt-3 flex items-center gap-2">
        {finished ? (
          <button
            type="button"
            onClick={expand}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-black transition hover:bg-accent-strong"
          >
            Open focus
          </button>
        ) : timer.status === "running" ? (
          <button
            type="button"
            onClick={timer.pause}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-black transition hover:bg-accent-strong"
          >
            <Pause className="h-3.5 w-3.5" />
            Pause
          </button>
        ) : (
          <button
            type="button"
            onClick={timer.resume}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-black transition hover:bg-accent-strong"
          >
            <Play className="h-3.5 w-3.5" />
            Resume
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            void handleStop();
          }}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-line px-3 text-xs font-medium text-muted transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
        >
          <Square className="h-3.5 w-3.5" />
          {finished ? "Close" : "Stop"}
        </button>
      </div>
    </div>
  );
}
