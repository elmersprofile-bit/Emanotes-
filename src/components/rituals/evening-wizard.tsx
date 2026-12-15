"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Moon, XCircle } from "lucide-react";
import { PriorityBadge } from "@/components/ui/badges";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useNow } from "@/hooks/use-now";
import { dateKeyOf, formatLongDate, todayKey } from "@/lib/dates";
import {
  findDailyLog,
  getFocusMinutesOnDate,
  getUnfinishedFromDate,
  isTaskAtRisk,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { Task } from "@/lib/types";
import { useUiStore } from "@/lib/ui-store";
import { formatMinutes } from "@/lib/utils";

export function EveningWizard() {
  const open = useUiStore((s) => s.eveningOpen);
  const setOpen = useUiStore((s) => s.setEveningOpen);
  const showToast = useUiStore((s) => s.showToast);

  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const dailyLogs = useAppStore((s) => s.dailyLogs);
  const saveDailyLog = useAppStore((s) => s.saveDailyLog);

  const now = useNow(30000);
  const today = todayKey(now);
  const todayLog = findDailyLog(dailyLogs, today);

  const completed = tasks.filter(
    (task) => task.status === "done" && dateKeyOf(task.completedAt) === today,
  );

  const missedMap = new Map<string, Task>();
  for (const task of getUnfinishedFromDate(tasks, blocks, today)) missedMap.set(task.id, task);
  for (const id of todayLog.topThree) {
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== "done") missedMap.set(task.id, task);
  }
  const missed = Array.from(missedMap.values());

  const [hours, setHours] = useState("");
  const [reflection, setReflection] = useState("");

  useEffect(() => {
    if (!open) return;
    const app = useAppStore.getState();
    const key = todayKey();
    const log = findDailyLog(app.dailyLogs, key);
    const focusHours = Math.round((getFocusMinutesOnDate(app.sessions, key) / 60) * 10) / 10;
    setReflection(log.reflection);
    setHours(
      log.actualHoursWorked !== null
        ? String(log.actualHoursWorked)
        : focusHours > 0
          ? String(focusHours)
          : "",
    );
  }, [open]);

  async function handleCloseDay() {
    const trimmed = reflection.trim();
    if (trimmed.length < 3) return;
    const numeric = hours.trim() === "" ? null : Number(hours);
    const actualHours =
      numeric !== null && Number.isFinite(numeric)
        ? Math.max(0, Math.min(24, numeric))
        : null;
    await saveDailyLog(today, {
      eveningShutdownDone: true,
      reflection: trimmed,
      actualHoursWorked: actualHours,
      missedTaskIds: missed.map((task) => task.id),
      completedTaskIds: completed.map((task) => task.id),
    });
    showToast("Day closed — reflection saved.", "success");
    setOpen(false);
  }

  const reflectionTooShort = reflection.trim().length < 3;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="content-anim fixed left-1/2 top-1/2 z-50 flex max-h-[92dvh] w-[min(760px,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl shadow-black/60 sm:max-h-[88vh] sm:w-[min(760px,94vw)]">
        <div className="border-b border-line px-4 pb-4 pt-4 pr-12 sm:px-6 sm:pt-5 sm:pr-14">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">
            <Moon className="h-4 w-4" />
            Evening Ritual
          </div>
          <DialogTitle className="mt-1 text-xl font-bold text-fg">Evening Shutdown</DialogTitle>
          <DialogDescription className="mt-0.5 text-sm text-muted">
            {formatLongDate(today)} — review the day, log your hours and write a short reflection
            before you close it.
          </DialogDescription>
          {todayLog.eveningShutdownDone ? (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Day already closed — you can update your reflection.
            </p>
          ) : null}
        </div>

        <div className="scroll-thin flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <section>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Completed
                <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-muted">
                  {completed.length}
                </span>
              </h3>
              {completed.length === 0 ? (
                <p className="mt-2 rounded-xl border border-line bg-surface-2/50 px-3 py-3 text-xs text-muted">
                  Nothing completed yet today — there is still time.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {completed.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-2"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span className="min-w-0 flex-1 truncate text-sm text-fg">{task.title}</span>
                      <PriorityBadge priority={task.priority} />
                      <span className="shrink-0 text-xs text-muted">
                        {formatMinutes(Math.round(task.actualMinutes))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-red-300">
                <XCircle className="h-4 w-4" />
                Missed
                <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-muted">
                  {missed.length}
                </span>
              </h3>
              {missed.length === 0 ? (
                <p className="mt-2 rounded-xl border border-line bg-surface-2/50 px-3 py-3 text-xs text-muted">
                  Nothing missed. Clean day.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {missed.map((task) => (
                    <li
                      key={task.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/5 px-2.5 py-2"
                    >
                      <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                      <span className="min-w-0 flex-1 basis-32 truncate text-sm text-fg">
                        {task.title}
                      </span>
                      <PriorityBadge priority={task.priority} />
                      <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
                      <span className="shrink-0 text-xs text-muted">
                        {formatMinutes(task.estimateMinutes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                Actual hours worked
              </span>
              <input
                type="number"
                min={0}
                max={24}
                step={0.25}
                inputMode="decimal"
                value={hours}
                onChange={(event) => setHours(event.target.value)}
                placeholder="e.g. 6.5"
                className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/20 sm:py-2"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                Reflection <span className="text-red-400">*</span>
              </span>
              <textarea
                value={reflection}
                onChange={(event) => setReflection(event.target.value)}
                placeholder="What went well? What derailed you? One thing to do better tomorrow…"
                className="min-h-28 w-full resize-y rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/20 sm:py-2"
              />
              {reflectionTooShort ? (
                <span className="text-[11px] text-muted">
                  Write at least a few words to close the day.
                </span>
              ) : null}
            </label>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-6 sm:py-4"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <p className="text-xs text-muted">
            Closing the day records completed vs missed tasks for your discipline score.
          </p>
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
              disabled={reflectionTooShort}
              onClick={() => {
                void handleCloseDay();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-black transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40 sm:h-9"
            >
              <Moon className="h-4 w-4" />
              Close the day
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
