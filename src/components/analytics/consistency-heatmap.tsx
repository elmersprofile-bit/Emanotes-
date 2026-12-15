"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import { fromDateKey, toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";

interface ScoreCell {
  date: string;
  score: number;
  hasData: boolean;
}

const WEEKS = 12;

type CellState = "future" | "empty" | "low" | "mid" | "good" | "great";

function stateOf(
  key: string,
  today: string,
  lookup: Map<string, ScoreCell>,
): { state: CellState; score: number | null } {
  if (key > today) return { state: "future", score: null };
  const entry = lookup.get(key);
  if (!entry || !entry.hasData) return { state: "empty", score: null };
  if (entry.score >= 85) return { state: "great", score: entry.score };
  if (entry.score >= 70) return { state: "good", score: entry.score };
  if (entry.score >= 50) return { state: "mid", score: entry.score };
  return { state: "low", score: entry.score };
}

/**
 * GitHub-style 12-week heatmap of daily discipline scores.
 * Rows are Sunday → Saturday, columns are weeks (oldest → newest).
 */
export function ConsistencyHeatmap({
  breakdowns,
  today,
}: {
  breakdowns: ScoreCell[];
  today: string;
}) {
  const lookup = useMemo(
    () => new Map(breakdowns.map((b) => [b.date, b])),
    [breakdowns],
  );

  const { weeks, monthLabels } = useMemo(() => {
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

    const columns: { key: string; date: Date; state: CellState; score: number | null }[][] = [];
    const labels: string[] = [];
    let previousMonth = -1;

    for (let w = 0; w < WEEKS; w += 1) {
      const days: { key: string; date: Date; state: CellState; score: number | null }[] = [];
      for (let d = 0; d < 7; d += 1) {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
        const key = toDateKey(date);
        const { state, score } = stateOf(key, today, lookup);
        days.push({ key, date, state, score });
      }
      columns.push(days);
      const sunday = days[0].date;
      const month = sunday.getMonth();
      labels.push(month !== previousMonth ? format(sunday, "MMM") : "");
      previousMonth = month;
    }
    return { weeks: columns, monthLabels: labels };
  }, [today, lookup]);

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto scroll-thin pb-1">
        <div className="inline-flex flex-col gap-1">
          <div className="flex pl-7">
            {monthLabels.map((label, w) => (
              <div
                key={w}
                className="h-4 w-[18px] shrink-0 whitespace-nowrap text-[10px] leading-none text-muted"
              >
                {label}
              </div>
            ))}
          </div>
          <div className="flex gap-[5px]">
            <div className="flex w-[22px] shrink-0 flex-col gap-[5px]">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <div
                  key={d}
                  className="flex h-[14px] items-center text-[9px] leading-none text-muted"
                >
                  {d === 1 ? "Mon" : d === 3 ? "Wed" : d === 5 ? "Fri" : ""}
                </div>
              ))}
            </div>
            {weeks.map((week, w) => (
              <div key={w} className="flex shrink-0 flex-col gap-[5px]">
                {week.map((cell) => (
                  <div
                    key={cell.key}
                    title={
                      cell.state === "future"
                        ? `${format(cell.date, "EEE, MMM d")} · upcoming`
                        : cell.score !== null
                          ? `${format(cell.date, "EEE, MMM d")} · discipline ${cell.score}%`
                          : `${format(cell.date, "EEE, MMM d")} · no signals`
                    }
                    className={cn(
                      "h-[14px] w-[14px] rounded-[4px]",
                      cell.state === "future" && "bg-surface-2/30",
                      cell.state === "empty" && "bg-surface-2",
                      cell.state === "low" && "bg-red-400/80",
                      cell.state === "mid" && "bg-amber-400/85",
                      cell.state === "good" && "bg-teal-400/90",
                      cell.state === "great" && "bg-accent shadow-[0_0_10px_-4px_var(--color-accent)]",
                    )}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 text-[10px] text-muted">
        <span>Off track</span>
        <span className="h-3 w-3 rounded-[3px] bg-red-400/80" />
        <span className="h-3 w-3 rounded-[3px] bg-amber-400/85" />
        <span className="h-3 w-3 rounded-[3px] bg-teal-400/90" />
        <span className="h-3 w-3 rounded-[3px] bg-accent" />
        <span>Excellent</span>
        <span className="ml-2 inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-surface-2" />
          No data
        </span>
      </div>
    </div>
  );
}
