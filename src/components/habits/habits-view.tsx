"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Check, Circle, Flame, Plus, Trash2, Trophy } from "lucide-react";
import { HabitHeatmap } from "@/components/habits/heatmap";
import { useNow } from "@/hooks/use-now";
import { getHabitBestStreak, getHabitStreak } from "@/lib/discipline";
import { addDaysKey, dateKeyOf, fromDateKey, todayKey, weekdayOf } from "@/lib/dates";
import { useAppStore } from "@/lib/store";
import type { Habit } from "@/lib/types";
import { DAY_NAMES_SHORT, HABIT_COLORS } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

function scheduleLabel(schedule: number[]): string {
  if (schedule.length >= 7) return "Every day";
  return [...schedule]
    .sort((a, b) => a - b)
    .map((d) => DAY_NAMES_SHORT[d])
    .join(", ");
}

export function HabitsView() {
  const now = useNow(60000);
  const today = todayKey(now);

  const habits = useAppStore((s) => s.habits);
  const habitChecks = useAppStore((s) => s.habitChecks);
  const addHabit = useAppStore((s) => s.addHabit);
  const deleteHabit = useAppStore((s) => s.deleteHabit);
  const toggleHabit = useAppStore((s) => s.toggleHabit);
  const showToast = useUiStore((s) => s.showToast);

  const [name, setName] = useState("");
  const [color, setColor] = useState(HABIT_COLORS[0]);
  const [schedule, setSchedule] = useState<number[]>(ALL_DAYS);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits],
  );

  const checkedToday = useMemo(
    () =>
      new Set(
        habitChecks.filter((c) => c.date === today).map((c) => c.habitId),
      ),
    [habitChecks, today],
  );

  const dueToday = useMemo(
    () =>
      activeHabits.filter(
        (h) =>
          h.schedule.includes(weekdayOf(today)) &&
          (dateKeyOf(h.createdAt) ?? "0000-00-00") <= today,
      ),
    [activeHabits, today],
  );
  const doneToday = dueToday.filter((h) => checkedToday.has(h.id)).length;

  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6)),
    [today],
  );

  const weekStats = useMemo(() => {
    let due = 0;
    let done = 0;
    for (const key of last7Days) {
      const dow = weekdayOf(key);
      const checked = new Set(
        habitChecks.filter((c) => c.date === key).map((c) => c.habitId),
      );
      for (const habit of activeHabits) {
        if (
          !habit.schedule.includes(dow) ||
          (dateKeyOf(habit.createdAt) ?? "0000-00-00") > key
        ) {
          continue;
        }
        due += 1;
        if (checked.has(habit.id)) done += 1;
      }
    }
    return {
      due,
      done,
      rate: due > 0 ? Math.round((done / due) * 100) : null,
    };
  }, [last7Days, activeHabits, habitChecks]);

  const bestCurrentStreak = activeHabits.reduce(
    (max, habit) => Math.max(max, getHabitStreak(habit, today, habitChecks)),
    0,
  );
  const bestEverStreak = activeHabits.reduce(
    (max, habit) => Math.max(max, getHabitBestStreak(habit, today, habitChecks)),
    0,
  );

  const toggleDay = (day: number) => {
    setSchedule((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      showToast("Give the habit a name first.", "warn");
      return;
    }
    if (schedule.length === 0) {
      showToast("Pick at least one day for this habit.", "warn");
      return;
    }
    await addHabit({ name: trimmed, color, schedule });
    showToast(`Habit “${trimmed}” added.`, "success");
    setName("");
    setColor(HABIT_COLORS[0]);
    setSchedule(ALL_DAYS);
  };

  const handleDelete = async (habit: Habit) => {
    if (
      !window.confirm(
        `Delete habit “${habit.name}”? Its check history will be removed.`,
      )
    ) {
      return;
    }
    await deleteHabit(habit.id);
    showToast(`Habit “${habit.name}” deleted.`);
  };

  return (
    <div className="h-full overflow-y-auto scroll-thin">
      <div className="mx-auto max-w-6xl space-y-5 p-4 sm:space-y-6 sm:p-6">
        {/* Header */}
        <div className="fade-up flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-amber-500/25 bg-amber-500/10 text-amber-300">
              <Flame className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                Habits &amp; Streaks
              </h1>
              <p className="mt-1 text-sm text-muted">
                Daily non-negotiables. Check them off and keep the chain alive.
              </p>
            </div>
          </div>
          <div className="card flex items-center gap-2 px-4 py-2.5 text-sm">
            <span className="text-muted">Today</span>
            <span className="font-bold tabular-nums text-fg">
              {doneToday}/{dueToday.length}
            </span>
            <span className="text-muted">habits done</span>
          </div>
        </div>

        {/* Weekly stats */}
        <div className="fade-up grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="card p-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              Active habits
            </div>
            <div className="mt-1.5 text-2xl font-bold leading-none tabular-nums">
              {activeHabits.length}
            </div>
          </div>
          <div className="card p-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              Current best streak
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold leading-none tabular-nums text-amber-300">
                {bestCurrentStreak}
              </span>
              <span className="text-xs text-muted">
                day{bestCurrentStreak === 1 ? "" : "s"}
              </span>
            </div>
          </div>
          <div className="card p-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              7-day completion
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold leading-none tabular-nums text-accent">
                {weekStats.rate !== null ? `${weekStats.rate}%` : "—"}
              </span>
              <span className="text-xs text-muted">
                {weekStats.done}/{weekStats.due}
              </span>
            </div>
          </div>
          <div className="card p-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              All-time best
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold leading-none tabular-nums">
                {bestEverStreak}
              </span>
              <span className="text-xs text-muted">
                day{bestEverStreak === 1 ? "" : "s"}
              </span>
            </div>
          </div>
        </div>

        {/* Add habit */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Plus className="h-4 w-4 text-accent" />
            New habit
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Habit name — e.g. Morning pages, 6:00 AM workout, No sugar"
              aria-label="Habit name"
              className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none sm:h-9"
            />
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-semibold text-black transition hover:bg-accent-strong sm:h-9"
            >
              <Plus className="h-4 w-4" />
              Add habit
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-muted">
                Color
              </span>
              <div className="flex items-center gap-1.5">
                {HABIT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    aria-pressed={color === c}
                    onClick={() => setColor(c)}
                    className={cn(
                      "h-7 w-7 rounded-full border border-white/10 transition sm:h-6 sm:w-6",
                      color === c &&
                        "ring-2 ring-fg ring-offset-2 ring-offset-surface",
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-muted">
                Repeat
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {DAY_NAMES_SHORT.map((label, day) => {
                  const active = schedule.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDay(day)}
                      className={cn(
                        "h-9 min-w-10 rounded-md border px-2 text-xs font-medium transition sm:h-7 sm:min-w-9",
                        active
                          ? "border-line-strong bg-surface-3 text-fg"
                          : "border-line bg-transparent text-muted hover:text-fg",
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </form>

        {/* Habit cards */}
        {activeHabits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface/50 p-10 text-center">
            <Flame className="mx-auto h-8 w-8 text-muted" />
            <h2 className="mt-3 text-base font-semibold">No habits yet</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">
              Add your first daily non-negotiable above. Streaks, heatmaps and the
              discipline score start building from the first check.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activeHabits.map((habit) => {
              const isDone = checkedToday.has(habit.id);
              const streak = getHabitStreak(habit, today, habitChecks);
              const best = getHabitBestStreak(habit, today, habitChecks);
              return (
                <section
                  key={habit.id}
                  className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="mt-0.5 h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: habit.color }}
                      />
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold">
                          {habit.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-muted">
                          {scheduleLabel(habit.schedule)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300"
                        title="Current streak of scheduled days checked"
                      >
                        <Flame className="h-3.5 w-3.5" />
                        {streak} day{streak === 1 ? "" : "s"}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs text-muted"
                        title="Best streak so far"
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        Best {best}
                      </span>
                      <button
                        type="button"
                        onClick={() => void toggleHabit(habit.id, today)}
                        aria-pressed={isDone}
                        className={cn(
                          "inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition sm:h-9 sm:py-1.5",
                          isDone
                            ? "shadow-[0_0_20px_-8px_currentColor]"
                            : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-fg",
                        )}
                        style={
                          isDone
                            ? {
                                borderColor: `${habit.color}80`,
                                color: habit.color,
                                backgroundColor: `${habit.color}1f`,
                              }
                            : undefined
                        }
                      >
                        {isDone ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                        {isDone ? "Done today" : "Mark today"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(habit)}
                        aria-label={`Delete habit ${habit.name}`}
                        title="Delete habit"
                        className="grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-red-500/10 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Last 7 days quick check */}
                  <div className="rounded-xl border border-line/70 bg-surface-2/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                        Last 7 days
                      </span>
                      <span className="text-[10px] text-muted">
                        Tap a day to check or uncheck
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      {last7Days.map((key) => {
                        const checked = habitChecks.some(
                          (c) => c.habitId === habit.id && c.date === key,
                        );
                        const scheduled =
                          habit.schedule.includes(weekdayOf(key)) &&
                          key >= (dateKeyOf(habit.createdAt) ?? "0000-00-00");
                        const isTodayKey = key === today;
                        const date = fromDateKey(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => void toggleHabit(habit.id, key)}
                            aria-pressed={checked}
                            aria-label={`${habit.name} on ${DAY_NAMES_SHORT[weekdayOf(key)]} ${date.getDate()} — ${checked ? "done" : scheduled ? "not done" : "not scheduled"}`}
                            title={`${DAY_NAMES_SHORT[weekdayOf(key)]}, ${date.getDate()} · ${checked ? "Done — tap to undo" : scheduled ? "Not done — tap to check" : "Not scheduled"}`}
                            className={cn(
                              "flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] transition sm:h-12 sm:max-w-12",
                              checked
                                ? "border-transparent font-semibold text-black"
                                : scheduled
                                  ? "border-line bg-surface text-fg hover:border-line-strong hover:bg-surface-2"
                                  : "border-line/50 bg-surface-2/30 text-muted/60 hover:text-fg",
                              isTodayKey && !checked && "ring-1 ring-inset ring-white/15",
                            )}
                            style={
                              checked
                                ? { backgroundColor: habit.color }
                                : isTodayKey && scheduled
                                  ? { borderColor: `${habit.color}80` }
                                  : undefined
                            }
                          >
                            <span
                              className={cn(
                                "text-[9px] font-semibold uppercase leading-none",
                                checked ? "text-black/65" : "opacity-70",
                              )}
                            >
                              {DAY_NAMES_SHORT[weekdayOf(key)].slice(0, 1)}
                            </span>
                            <span className="text-xs font-bold leading-none tabular-nums">
                              {date.getDate()}
                            </span>
                            <span
                              aria-hidden
                              className={cn(
                                "h-1 w-1 rounded-full",
                                checked
                                  ? "bg-black/60"
                                  : scheduled
                                    ? "bg-line-strong"
                                    : "bg-transparent",
                              )}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <HabitHeatmap habit={habit} checks={habitChecks} today={today} />
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
