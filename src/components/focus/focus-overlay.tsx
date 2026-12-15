"use client";

import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Activity,
  Check,
  CheckCircle2,
  Coffee,
  Minimize2,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { PriorityBadge, TagChip } from "@/components/ui/badges";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { useNow } from "@/hooks/use-now";
import { todayKey } from "@/lib/dates";
import { findDailyLog, getRemainingMinutes, isTaskAtRisk } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import { getElapsedMs, restartTimer, useTimerStore } from "@/lib/timer-store";
import type { SubTask } from "@/lib/types";
import { formatClockMs } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

const RING_RADIUS = 124;
const RING_CENTER = 140;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Flatten nested subtasks (parentId links) into depth-first order with depth. */
function flattenSubtasks(subtasks: SubTask[]): Array<{ subtask: SubTask; depth: number }> {
  const byParent = new Map<string | null, SubTask[]>();
  for (const subtask of subtasks) {
    const siblings = byParent.get(subtask.parentId) ?? [];
    siblings.push(subtask);
    byParent.set(subtask.parentId, siblings);
  }
  const result: Array<{ subtask: SubTask; depth: number }> = [];
  const seen = new Set<string>();
  const visit = (parentId: string | null, depth: number) => {
    for (const child of byParent.get(parentId) ?? []) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      result.push({ subtask: child, depth });
      visit(child.id, depth + 1);
    }
  };
  visit(null, 0);
  // Robustness: orphans whose parentId points at a missing subtask.
  for (const subtask of subtasks) {
    if (!seen.has(subtask.id)) {
      seen.add(subtask.id);
      result.push({ subtask, depth: 0 });
      visit(subtask.id, 1);
    }
  }
  return result;
}

export function FocusOverlay() {
  const focusOpen = useUiStore((s) => s.focusOpen);
  const setFocusOpen = useUiStore((s) => s.setFocusOpen);
  const setFocusMinimized = useUiStore((s) => s.setFocusMinimized);
  const showToast = useUiStore((s) => s.showToast);

  const tasks = useAppStore((s) => s.tasks);
  const dailyLogs = useAppStore((s) => s.dailyLogs);
  const addSubtask = useAppStore((s) => s.addSubtask);
  const toggleSubtask = useAppStore((s) => s.toggleSubtask);
  const addScratchpadItem = useAppStore((s) => s.addScratchpadItem);
  const toggleScratchpadTriaged = useAppStore((s) => s.toggleScratchpadTriaged);
  const deleteScratchpadItem = useAppStore((s) => s.deleteScratchpadItem);

  const timer = useTimerStore();
  const now = useNow(250);
  const [subtaskText, setSubtaskText] = useState("");
  const [scratchText, setScratchText] = useState("");

  const foundTask = timer.taskId ? (tasks.find((t) => t.id === timer.taskId) ?? null) : null;
  const today = todayKey(now);
  const todayLog = findDailyLog(dailyLogs, today);

  const elapsed = getElapsedMs(timer, now.getTime());
  const isStopwatch = timer.mode === "stopwatch";
  const hasTarget = timer.targetMs > 0;
  const remaining = hasTarget ? Math.max(0, timer.targetMs - elapsed) : 0;
  const progress = hasTarget ? Math.min(1, Math.max(0, elapsed / timer.targetMs)) : 0;
  const finished = foundTask !== null && timer.status === "idle" && timer.mode === "countdown";

  if (!focusOpen || !foundTask) return null;
  const task = foundTask;

  const clockText = formatClockMs(isStopwatch ? elapsed : remaining);
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const remainingMinutes = getRemainingMinutes(task);
  const flatSubtasks = flattenSubtasks(task.subtasks);
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;

  let modeLabel = "Flowtime";
  let modeIcon: ReactNode = <Activity className="h-4 w-4" />;
  if (timer.mode === "countdown") {
    modeLabel = "Countdown";
    modeIcon = <Timer className="h-4 w-4" />;
  } else if (timer.mode === "pomodoro") {
    if (timer.phase === "break") {
      modeLabel = `Pomodoro · Break · Cycle ${Math.max(1, timer.cycle)}`;
      modeIcon = <Coffee className="h-4 w-4" />;
    } else {
      modeLabel = `Pomodoro · Work · Cycle ${timer.cycle + 1}`;
      modeIcon = <Zap className="h-4 w-4" />;
    }
  }

  const ringTone =
    timer.phase === "break"
      ? "text-sky-400"
      : timer.status === "paused"
        ? "text-amber-300"
        : "text-accent";

  async function handleStopAndExit() {
    const logged = await timer.stop();
    if (logged > 0) {
      showToast(`Focus stopped — logged ${formatMinutes(Math.round(logged))}`, "default");
    }
    setFocusOpen(false);
    setFocusMinimized(false);
  }

  function handleMinimize() {
    setFocusOpen(false);
    setFocusMinimized(true);
  }

  function handleCloseFinished() {
    useTimerStore.getState().reset();
    setFocusOpen(false);
    setFocusMinimized(false);
  }

  function handleRestart() {
    const ok = restartTimer(task.id, "countdown");
    if (!ok) {
      showToast("Could not restart — the task may be blocked or already complete.", "warn");
    }
  }

  async function handleComplete() {
    if (timer.status !== "idle") {
      await timer.stop();
    } else {
      useTimerStore.getState().reset();
    }
    const ok = await useAppStore.getState().toggleTask(task.id);
    const fresh = useAppStore.getState().tasks.find((t) => t.id === task.id);
    if (ok && fresh) {
      showToast(
        `Completed "${fresh.title}" — Estimated: ${formatMinutes(fresh.estimateMinutes)} | Actual: ${formatMinutes(Math.round(fresh.actualMinutes))}`,
        "success",
      );
    } else if (!ok) {
      showToast("Could not complete this task — it is blocked by an open dependency.", "warn");
    }
    setFocusOpen(false);
    setFocusMinimized(false);
  }

  async function handleAddSubtask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = subtaskText.trim();
    if (!text) return;
    setSubtaskText("");
    await addSubtask(task.id, text);
  }

  async function handleAddScratch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = scratchText.trim();
    if (!text) return;
    setScratchText("");
    await addScratchpadItem(today, text);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus mode"
      className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-black text-fg"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(52,211,153,0.1),transparent_55%)]" />

      <header
        className="relative z-10 flex items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-10 sm:py-4"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted sm:text-xs sm:tracking-[0.2em]">
          <Zap className="h-4 w-4 shrink-0 text-accent" />
          Focus Mode
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleMinimize}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-3 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-fg"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Minimize
          </button>
          <button
            type="button"
            onClick={() => {
              void handleStopAndExit();
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-3 text-xs font-medium text-muted transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
          >
            <X className="h-3.5 w-3.5" />
            Exit
          </button>
        </div>
      </header>

      <main
        className="scroll-thin relative z-10 mx-auto grid w-full max-w-6xl flex-1 gap-4 overflow-y-auto px-4 pt-2 sm:gap-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10"
        style={{ paddingBottom: "max(2.5rem, env(safe-area-inset-bottom))" }}
      >
        {/* Active task + subtasks */}
        <section className="order-2 flex flex-col gap-4 py-1 lg:order-1">
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={task.priority} />
            {task.tags.map((tag) => (
              <TagChip key={tag} tag={tag} />
            ))}
            <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
          </div>

          <h1 className="text-balance text-2xl font-bold leading-tight text-fg sm:text-4xl">
            {task.title}
          </h1>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-line bg-surface/70 px-3 py-1.5 text-muted">
              Estimated{" "}
              <span className="font-semibold text-fg">{formatMinutes(task.estimateMinutes)}</span>
            </span>
            <span className="rounded-lg border border-line bg-surface/70 px-3 py-1.5 text-muted">
              Actual{" "}
              <span className="font-semibold text-accent">
                {formatMinutes(Math.round(task.actualMinutes))}
              </span>
            </span>
            <span className="rounded-lg border border-line bg-surface/70 px-3 py-1.5 text-muted">
              Remaining{" "}
              <span className="font-semibold text-fg">{formatMinutes(remainingMinutes)}</span>
            </span>
          </div>

          <div className="mt-2 rounded-2xl border border-line bg-surface/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">
                Subtasks
              </h2>
              {task.subtasks.length > 0 ? (
                <span className="text-xs text-muted">
                  {doneSubtasks}/{task.subtasks.length} done
                </span>
              ) : null}
            </div>

            {flatSubtasks.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                No subtasks yet. Break the work down if it helps you stay in flow.
              </p>
            ) : (
              <ul className="mt-2 space-y-1">
                {flatSubtasks.map(({ subtask, depth }) => (
                  <li key={subtask.id}>
                    <label
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg py-1.5 pr-2 text-sm transition hover:bg-surface-2"
                      style={{ paddingLeft: 8 + depth * 18 }}
                    >
                      <input
                        type="checkbox"
                        checked={subtask.done}
                        onChange={() => {
                          void toggleSubtask(task.id, subtask.id);
                        }}
                        className="h-4 w-4 shrink-0 accent-emerald-400"
                      />
                      <span
                        className={cn(
                          "min-w-0 flex-1 break-words",
                          subtask.done ? "text-muted line-through" : "text-fg",
                        )}
                      >
                        {subtask.title}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={(event) => {
                void handleAddSubtask(event);
              }}
              className="mt-3 flex items-center gap-2"
            >
              <input
                value={subtaskText}
                onChange={(event) => setSubtaskText(event.target.value)}
                placeholder="Add a subtask…"
                aria-label="New subtask"
                className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent/60 sm:py-2"
              />
              <button
                type="submit"
                aria-label="Add subtask"
                disabled={!subtaskText.trim()}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface-3 text-fg transition hover:bg-surface-3/70 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>

        {/* Timer + scratchpad */}
        <div className="order-1 flex flex-col gap-4 lg:order-2">
          <div className="rounded-3xl border border-line bg-surface/70 p-4 sm:p-6">
            {finished ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
                  Time&apos;s up
                </span>
                <div className="font-mono text-7xl font-semibold tabular-nums text-fg">00:00</div>
                <p className="max-w-xs text-sm text-muted">
                  Countdown complete. Log the work and mark the task done, or restart another round.
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleComplete();
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-black transition hover:bg-accent-strong sm:h-10"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Complete task
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 text-sm font-medium text-fg transition hover:bg-surface-3 sm:h-10"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Restart
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseFinished}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 text-sm font-medium text-muted transition hover:bg-surface-3 hover:text-fg sm:h-10"
                  >
                    <X className="h-4 w-4" />
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                  {modeIcon}
                  {modeLabel}
                </div>

                <div className="relative mx-auto mt-3 flex h-56 w-56 items-center justify-center sm:h-72 sm:w-72">
                  <svg
                    viewBox="0 0 280 280"
                    className={cn("absolute inset-0 h-full w-full -rotate-90", ringTone)}
                    aria-hidden="true"
                  >
                    <circle
                      cx={RING_CENTER}
                      cy={RING_CENTER}
                      r={RING_RADIUS}
                      fill="none"
                      stroke="rgba(255,255,255,0.07)"
                      strokeWidth="8"
                    />
                    <circle
                      cx={RING_CENTER}
                      cy={RING_CENTER}
                      r={RING_RADIUS}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={dashOffset}
                      className="transition-[stroke-dashoffset] duration-300 ease-linear"
                    />
                  </svg>
                  <div className="relative z-10 flex flex-col items-center">
                    <div
                      className="font-mono text-5xl font-semibold tabular-nums tracking-tight text-fg sm:text-7xl"
                      aria-live="off"
                    >
                      {clockText}
                    </div>
                    <div className="mt-2 text-xs text-muted">
                      {isStopwatch
                        ? "elapsed"
                        : timer.status === "paused"
                          ? "paused"
                          : timer.phase === "break"
                            ? "recharging"
                            : "remaining"}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {timer.status === "running" ? (
                    <button
                      type="button"
                      onClick={timer.pause}
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-black transition hover:bg-accent-strong sm:h-10"
                    >
                      <Pause className="h-4 w-4" />
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={timer.resume}
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-black transition hover:bg-accent-strong sm:h-10"
                    >
                      <Play className="h-4 w-4" />
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void handleStopAndExit();
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 text-sm font-medium text-fg transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 sm:h-10"
                  >
                    <Square className="h-4 w-4" />
                    Stop &amp; exit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleComplete();
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20 sm:h-10"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Complete task
                  </button>
                </div>

                <p className="mt-3 text-center text-[11px] text-muted">
                  Time is logged when the countdown finishes or when you stop. Minimize to keep it
                  running in the HUD.
                </p>
              </>
            )}
          </div>

          <section className="rounded-2xl border border-line bg-surface/70 p-4">
            <header className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-muted">
              <NotebookPen className="h-4 w-4" />
              Scratchpad
            </header>
            <p className="mt-1 text-xs text-muted">
              Parked thoughts to triage later. Get them out of your head without leaving focus.
            </p>

            <form
              onSubmit={(event) => {
                void handleAddScratch(event);
              }}
              className="mt-3 flex items-center gap-2"
            >
              <input
                value={scratchText}
                onChange={(event) => setScratchText(event.target.value)}
                placeholder="Capture a distracting thought…"
                aria-label="Scratchpad thought"
                className="w-full flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent/60 sm:py-2"
              />
              <button
                type="submit"
                aria-label="Add thought"
                disabled={!scratchText.trim()}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface-3 text-fg transition hover:bg-surface-3/70 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

            {todayLog.scratchpad.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-line px-3 py-2 text-xs text-muted">
                Nothing parked. Your head is clear.
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {todayLog.scratchpad.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2 rounded-lg border border-line bg-surface-2/60 px-2.5 py-2 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        void toggleScratchpadTriaged(today, item.id);
                      }}
                      title={item.triaged ? "Mark as parked" : "Mark as triaged"}
                      aria-label="Toggle triaged"
                      className={cn(
                        "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border transition",
                        item.triaged
                          ? "border-accent bg-accent/20 text-accent"
                          : "border-line-strong text-transparent hover:border-accent/60",
                      )}
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <span
                      className={cn(
                        "min-w-0 flex-1 break-words",
                        item.triaged ? "text-muted line-through" : "text-fg",
                      )}
                    >
                      {item.text}
                    </span>
                    {item.triaged ? (
                      <span className="mt-0.5 shrink-0 rounded bg-surface-3 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted">
                        triaged
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        void deleteScratchpadItem(today, item.id);
                      }}
                      aria-label="Delete thought"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded text-muted transition hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
