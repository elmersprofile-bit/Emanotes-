"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Flame,
  ListChecks,
  ListTodo,
  NotebookPen,
  Star,
  X,
} from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { todayKey } from "@/lib/dates";
import { findDailyLog } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

/** Short, self-hiding checklist that guides new users through the core loop. */
export function GettingStarted() {
  const now = useNow(60000);
  const today = todayKey(now);

  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const habits = useAppStore((s) => s.habits);
  const notes = useAppStore((s) => s.notes);
  const dailyLogs = useAppStore((s) => s.dailyLogs);
  const dismissed = useAppStore((s) => s.settings.checklistDismissed);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const setView = useUiStore((s) => s.setView);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const setMorningOpen = useUiStore((s) => s.setMorningOpen);

  const log = findDailyLog(dailyLogs, today);

  const steps = useMemo(
    () => [
      {
        id: "task",
        label: "Capture a task",
        hint: "Use plain words, or add !p1 and a time.",
        icon: ListTodo,
        done: tasks.length > 0,
        action: () => setCommandOpen(true),
      },
      {
        id: "top3",
        label: "Pick today's top 3",
        hint: "Choose the tasks that make today a win.",
        icon: Star,
        done: log.topThree.length > 0,
        action: () => setMorningOpen(true),
      },
      {
        id: "block",
        label: "Plan a time block",
        hint: "Schedule a task on the timeline.",
        icon: CalendarClock,
        done: blocks.some((b) => b.date === today),
        action: () => setView("planner"),
      },
      {
        id: "habit",
        label: "Add one habit",
        hint: "A small daily action you want to keep.",
        icon: Flame,
        done: habits.length > 0,
        action: () => setView("habits"),
      },
      {
        id: "note",
        label: "Write a note",
        hint: "Keep ideas and meeting notes in one place.",
        icon: NotebookPen,
        done: notes.some((n) => !n.isDaily),
        action: () => setView("notes"),
      },
    ],
    [blocks, habits, log.topThree.length, notes, setCommandOpen, setMorningOpen, setView, tasks.length, today],
  );

  const doneCount = steps.filter((step) => step.done).length;
  if (dismissed || doneCount === steps.length) return null;

  return (
    <section className="card fade-up p-4 sm:p-5" aria-label="Getting started">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-accent">
            <ListChecks className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-fg">Get started</h2>
            <p className="mt-0.5 text-xs text-muted">
              Five small steps. {doneCount} of {steps.length} done.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void updateSettings({ checklistDismissed: true })}
          aria-label="Hide getting started"
          title="Hide this checklist"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted/80 transition hover:bg-surface-3 hover:text-fg"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div
          className="h-full rounded-full bg-accent transition-all duration-500"
          style={{ width: `${Math.round((doneCount / steps.length) * 100)}%` }}
        />
      </div>

      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={step.action}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition",
                  step.done
                    ? "border-transparent bg-surface-2/40"
                    : "border-line bg-surface-2/30 hover:border-line-strong hover:bg-surface-2",
                )}
              >
                <span
                  className={cn(
                    "grid h-6 w-6 shrink-0 place-items-center rounded-full border transition",
                    step.done
                      ? "border-accent/40 bg-accent/15 text-accent"
                      : "border-line-strong text-muted group-hover:border-accent/60 group-hover:text-accent",
                  )}
                >
                  {step.done ? (
                    <Check className="h-3 w-3" strokeWidth={3} />
                  ) : (
                    <Icon className="h-3 w-3" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate text-xs font-medium",
                      step.done ? "text-muted" : "text-fg",
                    )}
                  >
                    {step.label}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted">
                    {step.hint}
                  </span>
                </span>
                <ArrowRight
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 transition",
                    step.done
                      ? "text-transparent"
                      : "text-muted/60 group-hover:translate-x-0.5 group-hover:text-accent",
                  )}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
