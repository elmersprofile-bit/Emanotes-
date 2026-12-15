"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Check, Circle, Flame, Plus, Trash2, Trophy } from "lucide-react";
import { HabitHeatmap } from "@/components/habits/heatmap";
import { useNow } from "@/hooks/use-now";
import { getHabitBestStreak, getHabitStreak } from "@/lib/discipline";
import { dateKeyOf, todayKey, weekdayOf } from "@/lib/dates";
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
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Habits &amp; Streaks</h1>
            <p className="mt-1 text-sm text-muted">
              Daily non-negotiables. Check them off and keep the chain alive.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface px-4 py-2 text-sm">
            <span className="text-muted">Today: </span>
            <span className="font-semibold tabular-nums text-fg">
              {doneToday}/{dueToday.length}
            </span>
            <span className="text-muted"> habits done</span>
          </div>
        </div>

        {/* Add habit */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-line bg-surface p-5"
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
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-black transition hover:bg-accent-strong"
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
                      "h-6 w-6 rounded-full border border-white/10 transition",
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
                        "h-7 min-w-9 rounded-md border px-2 text-xs font-medium transition",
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
                  className="space-y-4 rounded-xl border border-line bg-surface p-5"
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
                          "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition",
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
                        className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-red-500/10 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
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
