"use client";

import { useMemo, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { Activity, Flame, Target, Timer, TrendingUp } from "lucide-react";
import {
  DisciplineTrendChart,
  FocusMinutesChart,
  PlannedVsActualChart,
  type FocusDatum,
  type PlannedActualDatum,
  type ScoreDatum,
} from "@/components/analytics/charts";
import { ConsistencyHeatmap } from "@/components/analytics/consistency-heatmap";
import { useNow } from "@/hooks/use-now";
import {
  computeDiscipline,
  getAccuracyStats,
  getFocusStreak,
  scoreTone,
  type DisciplineBreakdown,
} from "@/lib/discipline";
import { dateKeyOf, fromDateKey, lastNDays, todayKey } from "@/lib/dates";
import {
  findDailyLog,
  getFocusMinutesOnDate,
  getPlannedMinutesOnDate,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import { cn, formatMinutes } from "@/lib/utils";

type RangeDays = 14 | 30;

const COMPONENT_COLORS: Record<string, string> = {
  tasks: "bg-emerald-500",
  blocks: "bg-sky-500",
  habits: "bg-amber-500",
  deadlines: "bg-rose-500",
};

const RANGE_OPTIONS: { value: RangeDays; label: string }[] = [
  { value: 14, label: "14 days" },
  { value: 30, label: "30 days" },
];

function StatCard({
  icon,
  label,
  value,
  unit,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  unit?: string;
  hint: string;
}) {
  return (
    <div className="card card-hover p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
        <span>{label}</span>
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-accent">
          {icon}
        </span>
      </div>
      <div className="mt-2 flex items-end gap-2">
        <span className="text-2xl font-bold leading-none tabular-nums">{value}</span>
        {unit ? <span className="pb-0.5 text-sm text-muted">{unit}</span> : null}
      </div>
      <p className="mt-2 text-xs text-muted">{hint}</p>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-line bg-surface p-3 sm:p-5">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
      </div>
      <div className="h-[200px] w-full sm:h-[220px]">{children}</div>
    </div>
  );
}

export function AnalyticsView() {
  const now = useNow(60000);
  const today = todayKey(now);

  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const sessions = useAppStore((s) => s.sessions);
  const habits = useAppStore((s) => s.habits);
  const habitChecks = useAppStore((s) => s.habitChecks);
  const dailyLogs = useAppStore((s) => s.dailyLogs);

  const [range, setRange] = useState<RangeDays>(14);

  const days = useMemo(() => lastNDays(range, now), [range, now]);
  const last7 = useMemo(() => lastNDays(7, now), [now]);

  const todayBreakdown = useMemo(
    () =>
      computeDiscipline(today, {
        tasks,
        blocks,
        habits,
        habitChecks,
        dailyLog: findDailyLog(dailyLogs, today),
      }),
    [today, tasks, blocks, habits, habitChecks, dailyLogs],
  );

  const breakdowns = useMemo<DisciplineBreakdown[]>(
    () =>
      days.map((key) =>
        computeDiscipline(key, {
          tasks,
          blocks,
          habits,
          habitChecks,
          dailyLog: findDailyLog(dailyLogs, key),
        }),
      ),
    [days, tasks, blocks, habits, habitChecks, dailyLogs],
  );

  const focusData = useMemo<FocusDatum[]>(
    () =>
      days.map((key) => ({
        label: format(fromDateKey(key), "MMM d"),
        focus: Math.round(getFocusMinutesOnDate(sessions, key)),
      })),
    [days, sessions],
  );

  const plannedActual = useMemo<PlannedActualDatum[]>(
    () =>
      days.map((key) => ({
        label: format(fromDateKey(key), "MMM d"),
        planned: getPlannedMinutesOnDate(blocks, key),
        actual: Math.round(getFocusMinutesOnDate(sessions, key)),
      })),
    [days, blocks, sessions],
  );

  const scoreData = useMemo<ScoreDatum[]>(
    () =>
      breakdowns.map((b) => ({
        label: format(fromDateKey(b.date), "MMM d"),
        score: b.hasData ? b.score : null,
      })),
    [breakdowns],
  );

  const weekBreakdowns = useMemo(
    () =>
      last7.map((key) =>
        computeDiscipline(key, {
          tasks,
          blocks,
          habits,
          habitChecks,
          dailyLog: findDailyLog(dailyLogs, key),
        }),
      ),
    [last7, tasks, blocks, habits, habitChecks, dailyLogs],
  );

  const weekScores = weekBreakdowns.filter((b) => b.hasData).map((b) => b.score);
  const weekAvg =
    weekScores.length > 0
      ? Math.round(weekScores.reduce((sum, s) => sum + s, 0) / weekScores.length)
      : null;

  const focusWeek = last7.reduce(
    (sum, key) => sum + getFocusMinutesOnDate(sessions, key),
    0,
  );

  const focusStreak = useMemo(
    () => getFocusStreak(sessions, today),
    [sessions, today],
  );

  const accuracy = useMemo(() => getAccuracyStats(tasks), [tasks]);

  const consistencyBreakdowns = useMemo(
    () =>
      lastNDays(84, now).map((key) =>
        computeDiscipline(key, {
          tasks,
          blocks,
          habits,
          habitChecks,
          dailyLog: findDailyLog(dailyLogs, key),
        }),
      ),
    [now, tasks, blocks, habits, habitChecks, dailyLogs],
  );

  const recent = useMemo(
    () =>
      [...last7].reverse().map((key) => {
        const breakdown = computeDiscipline(key, {
          tasks,
          blocks,
          habits,
          habitChecks,
          dailyLog: findDailyLog(dailyLogs, key),
        });
        const completed = tasks.filter(
          (t) => t.status === "done" && dateKeyOf(t.completedAt) === key,
        ).length;
        return {
          key,
          label: format(fromDateKey(key), "EEE, MMM d"),
          score: breakdown.hasData ? breakdown.score : null,
          completed,
          focus: Math.round(getFocusMinutesOnDate(sessions, key)),
        };
      }),
    [last7, tasks, blocks, habits, habitChecks, dailyLogs, sessions],
  );

  const tone = scoreTone(todayBreakdown.hasData ? todayBreakdown.score : 0);
  const hasAnyData =
    todayBreakdown.hasData ||
    sessions.length > 0 ||
    habits.length > 0 ||
    tasks.some((t) => t.status === "done");

  const varianceText = accuracy.avgVarianceMinutes;
  const varianceHint =
    accuracy.completedCount === 0 || varianceText === null
      ? "Complete tasks to calibrate estimates"
      : `Avg variance ${varianceText > 0 ? "+" : ""}${varianceText}m across ${accuracy.completedCount} completed`;

  return (
    <div className="h-full overflow-y-auto scroll-thin">
      <div className="mx-auto max-w-6xl space-y-5 p-4 sm:space-y-6 sm:p-6">
        {/* Header */}
        <div className="fade-up flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-accent/25 bg-accent/10 text-accent">
              <Activity className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                Discipline Analytics
              </h1>
              <p className="mt-1 text-sm text-muted">
                Focus streaks, planning accuracy and your daily discipline score.
              </p>
            </div>
          </div>
          <div
            className="inline-flex rounded-lg border border-line bg-surface p-1"
            role="group"
            aria-label="Chart range"
          >
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={range === option.value}
                onClick={() => setRange(option.value)}
                className={cn(
                  "h-9 rounded-md px-3 text-xs font-medium transition sm:h-7 sm:py-1",
                  range === option.value
                    ? "bg-surface-3 text-fg"
                    : "text-muted hover:text-fg",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {!hasAnyData ? (
          <p className="rounded-xl border border-dashed border-line bg-surface/50 px-4 py-3 text-sm text-muted">
            Complete tasks, habits or focus sessions to see insights. Charts fill
            in automatically as your local data grows.
          </p>
        ) : null}

        {/* Top cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          <div
            className={cn(
              "col-span-2 rounded-xl border p-3 sm:col-span-1 sm:p-4",
              todayBreakdown.hasData
                ? `${tone.bg} ${tone.ring}`
                : "border-line bg-surface",
            )}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium uppercase tracking-wider text-muted">
              <span>Today&apos;s score</span>
              <Activity className="h-4 w-4" />
            </div>
            <div className="mt-2 flex items-end gap-2">
              {todayBreakdown.hasData ? (
                <>
                  <span
                    className={cn(
                      "text-4xl font-bold leading-none tabular-nums",
                      tone.text,
                    )}
                  >
                    {todayBreakdown.score}
                  </span>
                  <span className="pb-0.5 text-sm text-muted">
                    / 100 · {tone.label}
                  </span>
                </>
              ) : (
                <span className="text-4xl font-bold leading-none text-muted">—</span>
              )}
            </div>
            <p className="mt-2 text-xs text-muted">
              {todayBreakdown.hasData
                ? "Tasks, blocks, habits and deadlines combined"
                : "No data yet for today"}
            </p>
          </div>

          <StatCard
            icon={<Flame className="h-4 w-4" />}
            label="Focus streak"
            value={String(focusStreak)}
            unit={focusStreak === 1 ? "day" : "days"}
            hint="Consecutive days with a focus session"
          />
          <StatCard
            icon={<Target className="h-4 w-4" />}
            label="7-day avg discipline"
            value={weekAvg !== null ? String(weekAvg) : "—"}
            unit={weekAvg !== null ? "/ 100" : undefined}
            hint="Average of days with scheduled or completed work"
          />
          <StatCard
            icon={<Timer className="h-4 w-4" />}
            label="Focus this week"
            value={formatMinutes(Math.round(focusWeek))}
            hint="Actual timer minutes over the last 7 days"
          />
          <StatCard
            icon={<TrendingUp className="h-4 w-4" />}
            label="Estimation accuracy"
            value={
              accuracy.accuracyPct !== null ? `${accuracy.accuracyPct}%` : "—"
            }
            hint={varianceHint}
          />
        </div>

        {/* Breakdown */}
        <div className="rounded-xl border border-line bg-surface p-3 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Today&apos;s discipline breakdown</h2>
            <span className="text-xs text-muted">
              {format(fromDateKey(today), "EEE, MMM d")} · weights re-normalised over
              available signals
            </span>
          </div>

          {todayBreakdown.hasData ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {todayBreakdown.components.map((component) => {
                const pct =
                  component.value === null ? 0 : Math.round(component.value * 100);
                return (
                  <div key={component.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-fg">{component.label}</span>
                      <span className="text-xs tabular-nums text-muted">
                        {component.weight} pts
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          COMPONENT_COLORS[component.key] ?? "bg-accent",
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span>{component.detail}</span>
                      <span className="tabular-nums">
                        {component.value === null ? "—" : `${pct}%`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              No signals yet today. Schedule a block, lock in your top 3, or check a
              habit — your score will appear here.
            </p>
          )}
        </div>

        {/* Consistency heatmap */}
        <div className="card p-3 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Discipline consistency</h2>
            <span className="text-xs text-muted">
              Last 12 weeks · darker cells mean a stronger day
            </span>
          </div>
          <div className="mt-4">
            <ConsistencyHeatmap breakdowns={consistencyBreakdowns} today={today} />
          </div>
        </div>

        {/* Charts */}
        <ChartCard
          title="Focus minutes per day"
          subtitle={`Actual focused time from timer sessions (last ${range} days)`}
        >
          <FocusMinutesChart data={focusData} />
        </ChartCard>

        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard
            title="Planned vs actual"
            subtitle="Scheduled block minutes (planned) compared with focused minutes (actual)"
          >
            <PlannedVsActualChart data={plannedActual} />
          </ChartCard>
          <ChartCard
            title="Discipline score trend"
            subtitle="Daily discipline score (0–100); gaps mean no scheduled or completed signals that day"
          >
            <DisciplineTrendChart data={scoreData} />
          </ChartCard>
        </div>

        {/* Recent days table */}
        <div className="rounded-xl border border-line bg-surface p-3 sm:p-5">
          <h2 className="text-sm font-semibold">Daily discipline · last 7 days</h2>
          <div className="mt-3 overflow-x-auto scroll-thin">
            <div className="min-w-[480px]">
              <div className="grid grid-cols-[1fr_90px_110px_100px] gap-2 border-b border-line px-1 pb-2 text-[11px] font-medium uppercase tracking-wider text-muted">
                <span>Day</span>
                <span className="text-right">Score</span>
                <span className="text-right">Tasks done</span>
                <span className="text-right">Focus</span>
              </div>
              {recent.map((row) => {
                const rowTone = row.score !== null ? scoreTone(row.score) : null;
                return (
                  <div
                    key={row.key}
                    className="grid grid-cols-[1fr_90px_110px_100px] items-center gap-2 border-b border-line/60 px-1 py-2 text-sm last:border-b-0"
                  >
                    <span
                      className={cn(
                        row.key === today ? "font-semibold text-fg" : "text-fg/90",
                      )}
                    >
                      {row.label}
                      {row.key === today ? " · Today" : ""}
                    </span>
                    <span
                      className={cn(
                        "text-right font-semibold tabular-nums",
                        rowTone ? rowTone.text : "text-muted",
                      )}
                    >
                      {row.score !== null ? `${row.score}%` : "—"}
                    </span>
                    <span className="text-right tabular-nums text-muted">
                      {row.completed}
                    </span>
                    <span className="text-right tabular-nums text-muted">
                      {row.focus > 0 ? formatMinutes(row.focus) : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
