"use client";

import { useEffect, useState } from "react";
import {
  AlarmClock,
  CalendarCheck2,
  CheckCircle2,
  ListTodo,
  MoveRight,
  RotateCcw,
  Sunrise,
  Undo2,
} from "lucide-react";
import { PriorityBadge } from "@/components/ui/badges";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useNow } from "@/hooks/use-now";
import { addDaysKey, dateKeyOf, formatLongDate, todayKey } from "@/lib/dates";
import { scheduleTaskAtNextSlot } from "@/lib/focus-actions";
import { findDailyLog, getUnfinishedFromDate, isTaskAtRisk } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { Priority, Task } from "@/lib/types";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

const PRIORITY_RANK: Record<Priority, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };

function sortOpenTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (rank !== 0) return rank;
    const aDeadline = a.deadline ? new Date(a.deadline).getTime() : Number.POSITIVE_INFINITY;
    const bDeadline = b.deadline ? new Date(b.deadline).getTime() : Number.POSITIVE_INFINITY;
    if (aDeadline !== bDeadline) return aDeadline - bDeadline;
    return a.order - b.order;
  });
}

export function MorningWizard() {
  const open = useUiStore((s) => s.morningOpen);
  const setOpen = useUiStore((s) => s.setMorningOpen);
  const showToast = useUiStore((s) => s.showToast);

  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const dailyLogs = useAppStore((s) => s.dailyLogs);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const unscheduleTask = useAppStore((s) => s.unscheduleTask);
  const saveDailyLog = useAppStore((s) => s.saveDailyLog);

  const now = useNow(30000);
  const today = todayKey(now);
  const todayLog = findDailyLog(dailyLogs, today);
  const yesterday = addDaysKey(today, -1);

  const unfinished = getUnfinishedFromDate(tasks, blocks, yesterday);
  const dueToday = tasks
    .filter(
      (task) =>
        task.status !== "done" && task.deadline !== null && dateKeyOf(task.deadline) === today,
    )
    .sort(
      (a, b) =>
        new Date(a.deadline as string).getTime() - new Date(b.deadline as string).getTime(),
    );
  const openTasks = sortOpenTasks(tasks.filter((task) => task.status !== "done"));

  const [selected, setSelected] = useState<string[]>([]);
  const [movedIds, setMovedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const app = useAppStore.getState();
    const key = todayKey();
    const log = findDailyLog(app.dailyLogs, key);
    const openIds = new Set(
      app.tasks.filter((task) => task.status !== "done").map((task) => task.id),
    );
    setSelected(log.topThree.filter((id) => openIds.has(id)));
    setMovedIds([]);
    setBusyId(null);
  }, [open]);

  function toggleTopThree(taskId: string) {
    if (selected.includes(taskId)) {
      setSelected(selected.filter((id) => id !== taskId));
      return;
    }
    if (selected.length >= 3) {
      showToast("Top 3 only — unselect one first", "warn");
      return;
    }
    setSelected([...selected, taskId]);
  }

  async function handleMoveToToday(task: Task) {
    setBusyId(task.id);
    const ok = await scheduleTaskAtNextSlot(task.id, today);
    if (ok) setMovedIds((prev) => (prev.includes(task.id) ? prev : [...prev, task.id]));
    setBusyId(null);
  }

  async function handleMarkDone(task: Task) {
    setBusyId(task.id);
    const ok = await toggleTask(task.id);
    if (!ok) showToast("Blocked by an open dependency.", "warn");
    setBusyId(null);
  }

  async function handleReturnToBacklog(task: Task) {
    setBusyId(task.id);
    await unscheduleTask(task.id);
    setBusyId(null);
  }

  async function handleLockIn() {
    await saveDailyLog(today, { topThree: selected, morningPlanDone: true });
    showToast("Morning plan locked in — top 3 set.", "success");
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="content-anim fixed left-1/2 top-1/2 z-50 flex max-h-[92dvh] w-[min(760px,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl shadow-black/60 sm:max-h-[88vh] sm:w-[min(760px,94vw)]">
        <div className="border-b border-line px-4 pb-4 pt-4 pr-12 sm:px-6 sm:pt-5 sm:pr-14">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            <Sunrise className="h-4 w-4" />
            Morning Ritual
          </div>
          <DialogTitle className="mt-1 text-xl font-bold text-fg">Morning Planning</DialogTitle>
          <DialogDescription className="mt-0.5 text-sm text-muted">
            {formatLongDate(today)} — clear yesterday, check deadlines, lock in your top 3.
          </DialogDescription>
          {todayLog.morningPlanDone ? (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">
              <CalendarCheck2 className="h-3.5 w-3.5" />
              You already planned today — changes will update your top 3.
            </p>
          ) : null}
        </div>

        <div className="scroll-thin flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* 1 — Yesterday's unfinished tasks */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <RotateCcw className="h-4 w-4 text-muted" />
              Yesterday&apos;s unfinished tasks
              <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-muted">
                {unfinished.length}
              </span>
            </h3>
            {unfinished.length === 0 ? (
              <p className="mt-2 rounded-xl border border-line bg-surface-2/50 px-4 py-3 text-sm text-muted">
                Nothing unfinished from yesterday. Clean slate.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {unfinished.map((task) => {
                  const moved = movedIds.includes(task.id);
                  const busy = busyId === task.id;
                  return (
                    <li
                      key={task.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1 basis-48">
                        <div className="flex flex-wrap items-center gap-2">
                          <PriorityBadge priority={task.priority} />
                          <span className="min-w-0 truncate text-sm font-medium text-fg">
                            {task.title}
                          </span>
                          <span className="text-xs text-muted">
                            {formatMinutes(task.estimateMinutes)}
                          </span>
                          <DeadlineBadge
                            deadline={task.deadline}
                            atRisk={isTaskAtRisk(task, now)}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {moved ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Scheduled today
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              void handleMoveToToday(task);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-3 px-2.5 py-2 text-xs font-medium text-fg transition hover:bg-surface-3/70 disabled:opacity-50 sm:py-1"
                          >
                            <MoveRight className="h-3.5 w-3.5" />
                            Move to today
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void handleMarkDone(task);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-3 px-2.5 py-2 text-xs font-medium text-emerald-300 transition hover:bg-surface-3/70 disabled:opacity-50 sm:py-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark done
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void handleReturnToBacklog(task);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-3 px-2.5 py-2 text-xs font-medium text-muted transition hover:bg-surface-3/70 hover:text-fg disabled:opacity-50 sm:py-1"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          Return to backlog
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 2 — Today's hard deadlines */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <AlarmClock className="h-4 w-4 text-amber-400" />
              Today&apos;s hard deadlines
              <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-muted">
                {dueToday.length}
              </span>
            </h3>
            {dueToday.length === 0 ? (
              <p className="mt-2 rounded-xl border border-line bg-surface-2/50 px-4 py-3 text-sm text-muted">
                No hard deadlines today.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {dueToday.map((task) => (
                  <li
                    key={task.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2.5"
                  >
                    <PriorityBadge priority={task.priority} />
                    <span className="min-w-0 flex-1 basis-48 truncate text-sm font-medium text-fg">
                      {task.title}
                    </span>
                    <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 3 — Top 3 Non-Negotiables */}
          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
                <ListTodo className="h-4 w-4 text-muted" />
                Lock in your top 3 Non-Negotiables
              </h3>
              <span className="shrink-0 text-xs text-muted">{selected.length}/3</span>
            </div>

            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {[0, 1, 2].map((slot) => {
                const id = selected[slot];
                const slotTask = id ? tasks.find((task) => task.id === id) : undefined;
                return (
                  <div
                    key={slot}
                    className={cn(
                      "flex min-h-[52px] items-center gap-2 rounded-xl border px-3 py-2 text-sm",
                      slotTask
                        ? "border-accent/40 bg-accent/10 text-fg"
                        : "border-dashed border-line text-muted",
                    )}
                  >
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-bold text-muted">
                      {slot + 1}
                    </span>
                    <span className="min-w-0 truncate">{slotTask ? slotTask.title : "Empty slot"}</span>
                  </div>
                );
              })}
            </div>

            <p className="mt-3 text-xs text-muted">
              Pick up to three tasks that must get done today. Click a task to toggle it.
            </p>

            {openTasks.length === 0 ? (
              <p className="mt-2 rounded-xl border border-line bg-surface-2/50 px-4 py-3 text-sm text-muted">
                No open tasks yet. Capture tasks with the command palette (Cmd/Ctrl + K) first.
              </p>
            ) : (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {openTasks.map((task) => {
                  const active = selected.includes(task.id);
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTopThree(task.id)}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition",
                          active
                            ? "border-accent/50 bg-accent/10"
                            : "border-line bg-surface-2/50 hover:bg-surface-2",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border",
                            active ? "border-accent bg-accent text-black" : "border-line-strong",
                          )}
                        >
                          {active ? <CheckCircle2 className="h-3 w-3" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <PriorityBadge priority={task.priority} />
                            <span className="min-w-0 flex-1 truncate text-sm text-fg">
                              {task.title}
                            </span>
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                            <span>{formatMinutes(task.estimateMinutes)}</span>
                            {task.status === "in_progress" ? <span>In progress</span> : null}
                            <DeadlineBadge
                              deadline={task.deadline}
                              atRisk={isTaskAtRisk(task, now)}
                            />
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-6 sm:py-4"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <p className="text-xs text-muted">{selected.length}/3 non-negotiables selected</p>
          <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-10 rounded-lg border border-line px-3 text-sm text-muted transition hover:bg-surface-2 hover:text-fg sm:h-9"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void handleLockIn();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-black transition hover:bg-accent-strong sm:h-9"
            >
              <CalendarCheck2 className="h-4 w-4" />
              Lock in today&apos;s plan
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
