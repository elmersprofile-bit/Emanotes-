"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import { dateKeyOf, fromDateKey, toDateKey, weekdayOf } from "@/lib/dates";
import type { Habit, HabitCheck } from "@/lib/types";
import { DAY_NAMES_SHORT } from "@/lib/ui";
import { cn } from "@/lib/utils";

const WEEKS = 13;

type DayState = "done" | "missed" | "unscheduled" | "before" | "future";

interface HeatCell {
  key: string;
  date: Date;
  state: DayState;
}

interface HabitWeeks {
  weeks: HeatCell[][];
  monthLabels: string[];
}

/** Build the last 13 weeks (columns) ending with the current week, Sun → Sat rows. */
function buildHabitWeeks(habit: Habit, today: string, checks: HabitCheck[]): HabitWeeks {
  const todayDate = fromDateKey(today);
  const weekStart = new Date(
    todayDate.getFullYear(),
    todayDate.getMonth(),
    todayDate.getDate() - todayDate.getDay(),
  );
  const start = new Date(
    weekStart.getFullYear(),
    weekStart.getMonth(),
    weekStart.getDate() - (WEEKS - 1) * 7,
  );

  const checked = new Set(
    checks.filter((c) => c.habitId === habit.id).map((c) => c.date),
  );
  const createdKey = dateKeyOf(habit.createdAt) ?? "0000-00-00";

  const weeks: HeatCell[][] = [];
  const monthLabels: string[] = [];
  let previousMonth = -1;

  for (let w = 0; w < WEEKS; w += 1) {
    const days: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + w * 7 + d,
      );
      const key = toDateKey(date);
      let state: DayState;
      if (key > today) {
        state = "future";
      } else if (!habit.schedule.includes(weekdayOf(key))) {
        state = "unscheduled";
      } else if (key < createdKey) {
        state = "before";
      } else if (checked.has(key)) {
        state = "done";
      } else {
        state = "missed";
      }
      days.push({ key, date, state });
    }
    weeks.push(days);

    // Label a column when its Sunday starts a new month (and always label the first).
    const sunday = days[0].date;
    const month = sunday.getMonth();
    monthLabels.push(month !== previousMonth ? format(sunday, "MMM") : "");
    previousMonth = month;
  }

  return { weeks, monthLabels };
}

function stateLabel(state: DayState): string {
  switch (state) {
    case "done":
      return "Done";
    case "missed":
      return "Missed";
    case "unscheduled":
      return "Not scheduled";
    case "before":
      return "Before habit started";
    default:
      return "Upcoming";
  }
}

/**
 * GitHub-style contribution heatmap for one habit:
 * 13 weekly columns (oldest → newest), Sunday–Saturday rows.
 */
export function HabitHeatmap({
  habit,
  checks,
  today,
}: {
  habit: Habit;
  checks: HabitCheck[];
  today: string;
}) {
  const { weeks, monthLabels } = useMemo(
    () => buildHabitWeeks(habit, today, checks),
    [habit, checks, today],
  );

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto scroll-thin pb-1">
        <div className="inline-flex flex-col gap-1">
          {/* Month labels aligned with the week columns */}
          <div className="flex pl-7">
            {monthLabels.map((label, w) => (
              <div
                key={w}
                className="h-4 w-[15px] shrink-0 whitespace-nowrap text-[10px] leading-none text-muted"
              >
                {label}
              </div>
            ))}
          </div>

          <div className="flex gap-[3px]">
            {/* Weekday labels */}
            <div className="flex w-[25px] shrink-0 flex-col gap-[3px]">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <div
                  key={d}
                  className="flex h-3 items-center text-[9px] leading-none text-muted"
                >
                  {d === 1 || d === 3 || d === 5 ? DAY_NAMES_SHORT[d] : ""}
                </div>
              ))}
            </div>

            {/* Week columns */}
            {weeks.map((week, w) => (
              <div key={w} className="flex shrink-0 flex-col gap-[3px]">
                {week.map((cell) => (
                  <div
                    key={cell.key}
                    title={`${format(cell.date, "EEE, MMM d")} · ${stateLabel(cell.state)}`}
                    className={cn(
                      "h-3 w-3 rounded-[3px]",
                      cell.state === "done" && "ring-1 ring-inset ring-white/10",
                      cell.state === "missed" && "bg-surface-3",
                      cell.state === "unscheduled" && "bg-surface-2 opacity-60",
                      (cell.state === "before" || cell.state === "future") &&
                        "bg-surface-2/40",
                    )}
                    style={
                      cell.state === "done" ? { backgroundColor: habit.color } : undefined
                    }
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-end gap-1.5 text-[10px] text-muted">
        <span>Less</span>
        {[0.25, 0.5, 0.75, 1].map((opacity) => (
          <span
            key={opacity}
            className="h-3 w-3 rounded-[3px]"
            style={{ backgroundColor: habit.color, opacity }}
          />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
