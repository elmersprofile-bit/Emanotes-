"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Circle,
  Clock3,
  Flame,
  ListTodo,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Star,
  Sunrise,
  Target,
  Timer,
} from "lucide-react";
import { GettingStarted } from "@/components/onboarding/getting-started";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { PriorityBadge } from "@/components/ui/badges";
import { ProgressRing } from "@/components/ui/progress-ring";
import { useNow } from "@/hooks/use-now";
import {
  dateKeyOf,
  formatLongDate,
  formatTimeOfDay,
  todayKey,
  weekdayOf,
} from "@/lib/dates";
import { computeDiscipline, scoreTone } from "@/lib/discipline";
import { startFocus } from "@/lib/focus-actions";
import { parseNaturalTask } from "@/lib/parser";
import {
  findDailyLog,
  getBacklogTasks,
  getBlocksOnDate,
  getBlockingTasks,
  getFocusMinutesOnDate,
  getPlannedMinutesOnDate,
  getUpcomingDeadlineTasks,
  isTaskAtRisk,
  isTaskBlocked,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import { getElapsedMs, useTimerStore } from "@/lib/timer-store";
import type { Task } from "@/lib/types";
import { formatClockMs, greetingForHour, PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

function StatCard({
  icon,
  label,
  value,
  hint,
  accentClass,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint: string;
  accentClass?: string;
}) {
  return (
    <div className="card card-hover p-3 sm:p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-muted">
          {label}
        </span>
        <span
          className={cn(
            "grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-muted",
            accentClass,
          )}
        >
          {icon}
        </span>
      </div>
      <div className="mt-2 text-xl font-bold leading-none tabular-nums sm:text-2xl">
        {value}
      </div>
      <p className="mt-1.5 truncate text-[11px] text-muted">{hint}</p>
    </div>
  );
}

function CardHeader({
  icon,
  title,
  badge,
  action,
}: {
  icon: ReactNode;
  title: string;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-surface-3 text-accent">
          {icon}
        </span>
        {title}
        {badge}
      </h2>
      {action}
    </header>
  );
}

export function TodayView() {
  const timer = useTimerStore();
  const now = useNow(timer.status === "running" ? 500 : 30000);
  const today = todayKey(now);

  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const habits = useAppStore((s) => s.habits);
  const habitChecks = useAppStore((s) => s.habitChecks);
  const dailyLogs = useAppStore((s) => s.dailyLogs);
  const sessions = useAppStore((s) => s.sessions);
  const notes = useAppStore((s) => s.notes);
  const settings = useAppStore((s) => s.settings);
  const addTask = useAppStore((s) => s.addTask);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const toggleHabit = useAppStore((s) => s.toggleHabit);
  const saveDailyLog = useAppStore((s) => s.saveDailyLog);

  const setView = useUiStore((s) => s.setView);
  const openTask = useUiStore((s) => s.openTask);
  const setMorningOpen = useUiStore((s) => s.setMorningOpen);
  const showToast = useUiStore((s) => s.showToast);

  const [capture, setCapture] = useState("");

  const log = findDailyLog(dailyLogs, today);
  const breakdown = computeDiscipline(today, {
    tasks,
    blocks,
    habits,
    habitChecks,
    dailyLog: log,
  });
  const tone = scoreTone(breakdown.hasData ? breakdown.score : 0);

  const dayBlocks = useMemo(() => getBlocksOnDate(blocks, today), [blocks, today]);
  const planned = getPlannedMinutesOnDate(blocks, today);
  const available = Math.max(0, settings.dayEndMinutes - settings.dayStartMinutes);
  const focusToday = Math.round(getFocusMinutesOnDate(sessions, today));
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const completedToday = tasks.filter(
    (t) => t.status === "done" && dateKeyOf(t.completedAt) === today,
  ).length;

  const topThreeTasks = log.topThree
    .map((id) => tasks.find((t) => t.id === id))
    .filter((t): t is Task => Boolean(t));
  const topOpen = topThreeTasks.filter((t) => t.status !== "done");
  const doneTop = topThreeTasks.length - topOpen.length;

  const backlog = useMemo(
    () => getBacklogTasks(tasks, blocks, today),
    [tasks, blocks, today],
  );

  const openTasks = tasks.filter((t) => t.status !== "done");
  const topCandidates = openTasks.filter((t) => !log.topThree.includes(t.id));

  const dueHabits = useMemo(() => {
    const dow = weekdayOf(today);
    return habits.filter(
      (h) =>
        !h.archived &&
        h.schedule.includes(dow) &&
        (dateKeyOf(h.createdAt) ?? "0000-00-00") <= today,
    );
  }, [habits, today]);
  const checkedToday = new Set(
    habitChecks.filter((c) => c.date === today).map((c) => c.habitId),
  );
  const habitsDone = dueHabits.filter((h) => checkedToday.has(h.id)).length;

  const upcomingBlock = dayBlocks.find((b) => {
    const task = tasks.find((t) => t.id === b.taskId);
    return task && task.status !== "done" && b.startMinutes + b.durationMinutes > nowMinutes;
  });

  const suggestedTask = useMemo(() => {
    const seen = new Set<string>();
    const ordered: Task[] = [];
    const push = (task: Task | undefined) => {
      if (!task || seen.has(task.id) || task.status === "done") return;
      if (isTaskBlocked(task, tasks)) return;
      seen.add(task.id);
      ordered.push(task);
    };
    for (const task of topThreeTasks) push(task);
    for (const block of dayBlocks) {
      push(tasks.find((t) => t.id === block.taskId));
    }
    for (const task of openTasks) push(task);
    // Prefer higher priority when falling back to any open task.
    ordered.sort((a, b) => {
      const rank: Record<string, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };
      return (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3);
    });
    return ordered[0] ?? null;
  }, [topThreeTasks, dayBlocks, tasks, openTasks]);

  const focusList = useMemo(() => {
    const base = getUpcomingDeadlineTasks(tasks, now, 3);
    const ids = new Set(base.map((t) => t.id));
    const risky = tasks.filter(
      (t) =>
        !ids.has(t.id) &&
        t.status !== "done" &&
        t.deadline &&
        isTaskAtRisk(t, now),
    );
    const merged = [...base, ...risky].sort((a, b) => {
      const at = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const bt = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      return at - bt;
    });
    return merged.slice(0, 4);
  }, [tasks, now]);

  const timerTask = timer.taskId ? tasks.find((t) => t.id === timer.taskId) : null;
  const timerActive = timer.taskId !== null && timer.status !== "idle" && timerTask;
  const elapsed = getElapsedMs(timer, now.getTime());
  const hasTarget = timer.targetMs > 0;
  const remaining = hasTarget ? Math.max(0, timer.targetMs - elapsed) : 0;
  const clockText = formatClockMs(hasTarget ? remaining : elapsed);
  const timerProgress = hasTarget
    ? Math.min(1, Math.max(0, elapsed / timer.targetMs))
    : 0;
  const phaseLabel =
    timer.mode === "pomodoro"
      ? timer.phase === "break"
        ? "Pomodoro break"
        : `Pomodoro · cycle ${timer.cycle + 1}`
      : timer.mode === "stopwatch"
        ? "Flowtime"
        : "Countdown";

  const captureDraft = useMemo(() => parseNaturalTask(capture, now), [capture, now]);

  async function handleCapture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = capture.trim();
    if (!text) return;
    const parsed = parseNaturalTask(text, new Date());
    const created = await addTask({
      title: parsed.title,
      priority: parsed.priority,
      tags: parsed.tags,
      estimateMinutes: parsed.estimateMinutes ?? 30,
      deadline: parsed.deadline,
      energy: parsed.energy ?? "medium",
    });
    setCapture("");
    showToast(`Added “${created.title}” to the backlog.`, "success");
  }

  async function handleToggleTask(task: Task) {
    const ok = await toggleTask(task.id);
    if (!ok) {
      const state = useAppStore.getState();
      const fresh = state.tasks.find((t) => t.id === task.id);
      const blockers = fresh ? getBlockingTasks(fresh, state.tasks) : [];
      showToast(
        `Blocked by: ${blockers.map((b) => b.title).join(", ") || "an open task"}`,
        "warn",
      );
    }
  }

  async function addTopThree(id: string) {
    if (!id || log.topThree.length >= 3) return;
    await saveDailyLog(today, { topThree: [...log.topThree, id] });
    const task = tasks.find((t) => t.id === id);
    showToast(`Locked in “${task?.title ?? "task"}” as a non-negotiable.`, "success");
  }

  async function removeTopThree(id: string) {
    await saveDailyLog(today, {
      topThree: log.topThree.filter((x) => x !== id),
    });
  }

  async function stopTimer() {
    const logged = await useTimerStore.getState().stop();
    if (logged > 0) {
      showToast(`Focus stopped — logged ${formatMinutes(Math.round(logged))}.`, "default");
    }
  }

  async function openJournal() {
    const note = await useAppStore.getState().ensureDailyNote(today);
    useUiStore.getState().requestOpenNote(note.id);
    setView("notes");
  }

  const summaryBits: string[] = [];
  if (topThreeTasks.length > 0) {
    summaryBits.push(`${doneTop}/${topThreeTasks.length} non-negotiables done`);
  }
  if (dayBlocks.length > 0) {
    summaryBits.push(
      upcomingBlock
        ? `next block at ${formatTimeOfDay(upcomingBlock.startMinutes)}`
        : `${dayBlocks.length} block${dayBlocks.length === 1 ? "" : "s"} today`,
    );
  } else {
    summaryBits.push("no blocks scheduled yet");
  }

  const isBlank =
    tasks.length === 0 &&
    habits.length === 0 &&
    blocks.length === 0 &&
    sessions.length === 0 &&
    !notes.some((note) => !note.isDaily);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-4 p-3 pb-10 sm:space-y-5 sm:p-6">
        {/* Hero */}
        <section className="panel-hero fade-up relative overflow-hidden rounded-2xl p-4 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                {formatLongDate(today)}
              </div>
              <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-tight sm:text-[32px]">
                {greetingForHour(now.getHours())}
                <span className="text-gradient">.</span>
              </h1>
              <p className="mt-1.5 text-sm text-muted">
                {isBlank
                  ? "Start with one small task. Everything else can wait."
                  : summaryBits.join(" · ")}
              </p>

              <form onSubmit={(e) => void handleCapture(e)} className="mt-4 max-w-2xl">
                <div className="flex items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Plus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      value={capture}
                      onChange={(e) => setCapture(e.target.value)}
                      placeholder='Quick capture — try "Write report !p1 45m due 5pm"'
                      aria-label="Quick capture a task"
                      className="h-11 w-full rounded-xl border border-line bg-surface-2/90 pl-9 pr-3 text-sm text-fg placeholder:text-muted outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/20"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!capture.trim()}
                    aria-label="Add task"
                    className="press btn-primary inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-black transition hover:brightness-105 disabled:shadow-none sm:px-4"
                  >
                    <Plus className="h-4 w-4" />
                    <span className="hidden sm:inline">Add task</span>
                  </button>
                </div>
                {capture.trim() ? (
                  <div className="fade-in mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                    <span className="truncate font-medium text-fg">{captureDraft.title}</span>
                    <PriorityBadge priority={captureDraft.priority} />
                    {captureDraft.estimateMinutes ? (
                      <span>{formatMinutes(captureDraft.estimateMinutes)}</span>
                    ) : null}
                    {captureDraft.tags.map((tag) => (
                      <span key={tag} className="rounded-full bg-surface-3 px-2 py-0.5">
                        #{tag}
                      </span>
                    ))}
                    {captureDraft.deadline ? (
                      <DeadlineBadge deadline={captureDraft.deadline} />
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-2 hidden text-[11px] text-muted sm:block">
                    Plain words work. Add{" "}
                    <code className="rounded bg-surface-3 px-1 py-0.5 text-[10px] text-fg">!p1</code>{" "}
                    for priority,{" "}
                    <code className="rounded bg-surface-3 px-1 py-0.5 text-[10px] text-fg">#work</code>{" "}
                    for a tag,{" "}
                    <code className="rounded bg-surface-3 px-1 py-0.5 text-[10px] text-fg">45m</code>{" "}
                    for time, or{" "}
                    <code className="rounded bg-surface-3 px-1 py-0.5 text-[10px] text-fg">due 5pm</code>{" "}
                    for a deadline.
                  </p>
                )}
              </form>
            </div>

            {/* Discipline ring */}
            {!isBlank ? (
            <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-line bg-surface/60 p-4 lg:w-[280px]">
              <ProgressRing
                value={breakdown.hasData ? breakdown.score / 100 : 0}
                size={92}
                stroke={8}
                className={breakdown.hasData ? tone.text : "text-muted"}
                ariaLabel={`Discipline score ${breakdown.hasData ? breakdown.score : 0} out of 100`}
              >
                <div className="text-center">
                  <div className="text-2xl font-bold leading-none tabular-nums">
                    {breakdown.hasData ? breakdown.score : "—"}
                  </div>
                  <div className="mt-0.5 text-[9px] uppercase tracking-wider text-muted">
                    / 100
                  </div>
                </div>
              </ProgressRing>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Discipline today
                </div>
                <div className={cn("mt-1 text-lg font-bold", breakdown.hasData ? tone.text : "text-muted")}>
                  {breakdown.hasData ? tone.label : "No data yet"}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-muted">
                  {!breakdown.hasData
                    ? "Schedule a block or check a habit to start your score."
                    : breakdown.score === 0
                      ? "Complete a task or a habit to raise your score."
                      : "Built from tasks, blocks, habits and deadlines."}
                </p>
              </div>
            </div>
            ) : null}
          </div>
        </section>

        <GettingStarted />

        {!isBlank ? (
          <>
        {/* Stats */}
        <div className="fade-up grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <StatCard
            icon={<CalendarClock className="h-3.5 w-3.5" />}
            label="Planned today"
            value={`${formatMinutes(planned)}`}
            hint={
              available > 0
                ? `of ${formatMinutes(available)} waking hours`
                : "Set waking hours in Settings"
            }
            accentClass={planned > available && available > 0 ? "text-red-300" : "text-accent"}
          />
          <StatCard
            icon={<Timer className="h-3.5 w-3.5" />}
            label="Focus today"
            value={formatMinutes(focusToday)}
            hint="Tracked with the focus timer"
            accentClass="text-sky-300"
          />
          <StatCard
            icon={<Check className="h-3.5 w-3.5" />}
            label="Completed today"
            value={String(completedToday)}
            hint={`${topOpen.length} of ${topThreeTasks.length || 3} top 3 open`}
            accentClass="text-emerald-300"
          />
          <StatCard
            icon={<ListTodo className="h-3.5 w-3.5" />}
            label="Open tasks"
            value={String(openTasks.length)}
            hint={`${backlog.length} still in the backlog`}
            accentClass="text-amber-300"
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Left column */}
          <div className="space-y-4 lg:col-span-2">
            {/* Top 3 */}
            <section className="card fade-up p-4">
              <CardHeader
                icon={<Target className="h-3.5 w-3.5" />}
                title="Today's top 3"
                badge={
                  <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
                    {doneTop}/{topThreeTasks.length}
                  </span>
                }
                action={
                  <button
                    type="button"
                    onClick={() => setMorningOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 text-[11px] font-medium text-muted transition hover:border-line-strong hover:text-fg"
                  >
                    <Sunrise className="h-3 w-3" />
                    Morning plan
                  </button>
                }
              />

              {topThreeTasks.length === 0 ? (
                <div className="mt-3 rounded-xl border border-dashed border-line bg-surface-2/40 px-4 py-5 text-center">
                  <Star className="mx-auto h-5 w-5 text-amber-300/80" />
                  <p className="mt-2 text-sm font-medium">No non-negotiables locked in yet.</p>
                  <p className="mt-1 text-xs text-muted">
                    Pick up to three tasks that make today a win. Add one below or run the
                    morning plan.
                  </p>
                </div>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {topThreeTasks.map((task) => {
                    const done = task.status === "done";
                    const blocked = !done && isTaskBlocked(task, tasks);
                    return (
                      <li
                        key={task.id}
                        className={cn(
                          "group flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition",
                          done
                            ? "border-emerald-500/20 bg-emerald-500/5"
                            : "border-line bg-surface-2/50 hover:border-line-strong",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggleTask(task)}
                          aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
                          className={cn(
                            "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition",
                            done
                              ? "border-accent bg-accent text-black"
                              : "border-line-strong hover:border-accent",
                          )}
                        >
                          {done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                        </button>
                        <button
                          type="button"
                          onClick={() => openTask(task.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span
                            className={cn(
                              "block break-words text-sm font-medium",
                              done && "text-muted line-through",
                            )}
                          >
                            {task.title}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                            <PriorityBadge priority={task.priority} />
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Timer className="h-3 w-3" />
                              {formatMinutes(task.estimateMinutes)}
                            </span>
                            {blocked ? (
                              <span className="text-amber-300">Blocked</span>
                            ) : null}
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {!done ? (
                            <button
                              type="button"
                              onClick={() => startFocus(task.id, "countdown")}
                              aria-label={`Start focus on ${task.title}`}
                              title="Start focus"
                              className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-accent/15 hover:text-accent"
                            >
                              <Play className="h-3.5 w-3.5" fill="currentColor" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void removeTopThree(task.id)}
                            aria-label={`Remove ${task.title} from top 3`}
                            title="Remove from top 3"
                            className="grid h-8 w-8 place-items-center rounded-lg text-muted/70 transition hover:bg-surface-3 hover:text-fg"
                          >
                            <span aria-hidden className="text-base leading-none">
                              ×
                            </span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {log.topThree.length < 3 && topCandidates.length > 0 ? (
                <select
                  value=""
                  onChange={(e) => {
                    const id = e.target.value;
                    if (id) void addTopThree(id);
                  }}
                  aria-label="Add a non-negotiable task"
                  className="mt-2.5 h-10 w-full rounded-xl border border-dashed border-line bg-transparent px-3 text-xs text-muted outline-none transition hover:border-accent/50 hover:text-fg focus:border-accent/60 sm:h-9"
                >
                  <option value="">+ Add a non-negotiable…</option>
                  {topCandidates.slice(0, 40).map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.priority} · {task.title}
                    </option>
                  ))}
                </select>
              ) : null}
            </section>

            {/* Today schedule */}
            <section className="card fade-up p-4">
              <CardHeader
                icon={<Clock3 className="h-3.5 w-3.5" />}
                title="Today's schedule"
                badge={
                  <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
                    {dayBlocks.length} block{dayBlocks.length === 1 ? "" : "s"}
                  </span>
                }
                action={
                  <button
                    type="button"
                    onClick={() => setView("planner")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 text-[11px] font-medium text-muted transition hover:border-line-strong hover:text-fg"
                  >
                    Open planner
                    <ArrowRight className="h-3 w-3" />
                  </button>
                }
              />
              {dayBlocks.length === 0 ? (
                <div className="mt-3 rounded-xl border border-dashed border-line bg-surface-2/40 px-4 py-5 text-center">
                  <p className="text-sm font-medium">Nothing blocked yet.</p>
                  <p className="mt-1 text-xs text-muted">
                    Drag tasks onto the timeline or let the planner fill free slots for you.
                  </p>
                  <button
                    type="button"
                    onClick={() => setView("planner")}
                    className="press mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-black transition hover:bg-accent-strong"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    Plan my day
                  </button>
                </div>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {dayBlocks.map((block) => {
                    const task = tasks.find((t) => t.id === block.taskId);
                    if (!task) return null;
                    const done = task.status === "done";
                    const isNow =
                      block.startMinutes <= nowMinutes &&
                      block.startMinutes + block.durationMinutes > nowMinutes &&
                      !done;
                    return (
                      <li
                        key={block.id}
                        className={cn(
                          "flex items-stretch gap-3 rounded-xl border px-3 py-2 transition",
                          isNow
                            ? "border-accent/50 bg-accent/[0.07]"
                            : "border-line bg-surface-2/50 hover:border-line-strong",
                          done && "opacity-70",
                        )}
                      >
                        <div className="flex w-[74px] shrink-0 flex-col justify-center border-r border-line/70 pr-2 text-right sm:w-[88px]">
                          <span className="text-xs font-semibold tabular-nums">
                            {formatTimeOfDay(block.startMinutes)}
                          </span>
                          <span className="text-[10px] tabular-nums text-muted">
                            {formatTimeOfDay(block.startMinutes + block.durationMinutes)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openTask(task.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className={cn(
                              "h-8 w-1 shrink-0 rounded-full",
                              PRIORITY_META[task.priority].bar,
                            )}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "truncate text-sm font-medium",
                                  done && "text-muted line-through",
                                )}
                              >
                                {task.title}
                              </span>
                              {isNow ? (
                                <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-accent">
                                  Now
                                </span>
                              ) : null}
                              {done ? (
                                <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                                  Done
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-muted">
                              {formatMinutes(block.durationMinutes)} ·{" "}
                              {PRIORITY_META[task.priority].label}
                            </span>
                          </span>
                        </button>
                        {!done ? (
                          <button
                            type="button"
                            onClick={() => startFocus(task.id, "countdown")}
                            aria-label={`Start focus on ${task.title}`}
                            title="Start focus on this block"
                            className="grid h-9 w-9 shrink-0 place-items-center self-center rounded-lg border border-line bg-surface text-muted transition hover:border-accent/50 hover:text-accent"
                          >
                            <Play className="h-3.5 w-3.5" fill="currentColor" />
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Deadlines */}
            {focusList.length > 0 ? (
              <section className="card fade-up p-4">
                <CardHeader
                  icon={<Flame className="h-3.5 w-3.5" />}
                  title="Deadlines to watch"
                />
                <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {focusList.map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => openTask(task.id)}
                        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-surface-2/50 px-3 py-2 text-left transition hover:border-line-strong hover:bg-surface-2"
                      >
                        <span
                          className={cn(
                            "h-2 w-2 shrink-0 rounded-full",
                            PRIORITY_META[task.priority].dot,
                          )}
                        />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium">
                          {task.title}
                        </span>
                        <DeadlineBadge
                          deadline={task.deadline}
                          atRisk={isTaskAtRisk(task, now)}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          {/* Right column */}
          <div className="space-y-4">
            {/* Focus */}
            <section className="panel-hero fade-up rounded-2xl p-4">
              <CardHeader
                icon={<Timer className="h-3.5 w-3.5" />}
                title="Focus session"
              />
              {timerActive && timerTask ? (
                <div className="mt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">
                    {phaseLabel}
                  </p>
                  <p className="mt-1 truncate text-sm font-medium">{timerTask.title}</p>
                  <div className="mt-2 font-mono text-4xl font-semibold tabular-nums">
                    {clockText}
                  </div>
                  {timer.status === "running" ? (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className="h-full rounded-full bg-accent transition-[width] duration-500"
                        style={{ width: `${Math.round(timerProgress * 100)}%` }}
                      />
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted">Paused — resume when ready.</p>
                  )}
                  <div className="mt-3 flex items-center gap-2">
                    {timer.status === "running" ? (
                      <button
                        type="button"
                        onClick={timer.pause}
                        className="press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent text-xs font-semibold text-black transition hover:bg-accent-strong"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={timer.resume}
                        className="press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent text-xs font-semibold text-black transition hover:bg-accent-strong"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void stopTimer()}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-muted transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Stop
                    </button>
                  </div>
                </div>
              ) : suggestedTask ? (
                <div className="mt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                    Suggested next
                  </p>
                  <p className="mt-1 text-sm font-medium">{suggestedTask.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                    <PriorityBadge priority={suggestedTask.priority} />
                    <span>{formatMinutes(suggestedTask.estimateMinutes)} estimate</span>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => startFocus(suggestedTask.id, "countdown")}
                      className="press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-semibold text-black transition hover:bg-accent-strong"
                    >
                      <Play className="h-3.5 w-3.5" fill="currentColor" />
                      Start countdown
                    </button>
                    <button
                      type="button"
                      onClick={() => startFocus(suggestedTask.id, "pomodoro")}
                      className="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-surface px-3 text-xs font-medium text-fg transition hover:border-accent/50 hover:text-accent"
                    >
                      Pomodoro
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  No open task to focus on. Capture a task above to get started.
                </p>
              )}
            </section>

            {/* Habits */}
            <section className="card fade-up p-4">
              <CardHeader
                icon={<Flame className="h-3.5 w-3.5" />}
                title="Habits today"
                badge={
                  dueHabits.length > 0 ? (
                    <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted">
                      {habitsDone}/{dueHabits.length}
                    </span>
                  ) : undefined
                }
                action={
                  <button
                    type="button"
                    onClick={() => setView("habits")}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-surface-3 hover:text-fg"
                    aria-label="Open habits"
                    title="Open habits"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                }
              />
              {dueHabits.length === 0 ? (
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  No habits scheduled for today.{" "}
                  <button
                    type="button"
                    onClick={() => setView("habits")}
                    className="text-accent underline-offset-2 hover:underline"
                  >
                    Add a habit
                  </button>
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {dueHabits.map((habit) => {
                    const done = checkedToday.has(habit.id);
                    return (
                      <li key={habit.id}>
                        <button
                          type="button"
                          onClick={() => void toggleHabit(habit.id, today)}
                          aria-pressed={done}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition",
                            done
                              ? "border-transparent bg-surface-2"
                              : "border-line bg-surface-2/40 hover:border-line-strong",
                          )}
                          style={
                            done
                              ? {
                                  backgroundColor: `${habit.color}14`,
                                  borderColor: `${habit.color}55`,
                                }
                              : undefined
                          }
                        >
                          <span
                            className="grid h-5 w-5 shrink-0 place-items-center rounded-full border"
                            style={{
                              borderColor: habit.color,
                              backgroundColor: done ? habit.color : "transparent",
                            }}
                          >
                            {done ? (
                              <Check className="h-3 w-3 text-black" strokeWidth={3} />
                            ) : (
                              <Circle className="h-2 w-2 opacity-0" />
                            )}
                          </span>
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate text-xs font-medium",
                              done && "text-muted",
                            )}
                          >
                            {habit.name}
                          </span>
                          {done ? (
                            <span
                              className="text-[10px] font-semibold uppercase tracking-wide"
                              style={{ color: habit.color }}
                            >
                              Done
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Discipline breakdown */}
            {breakdown.hasData ? (
              <details className="card fade-up group p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-surface-3 text-accent">
                      <Target className="h-3.5 w-3.5" />
                    </span>
                    Why this score?
                  </span>
                  <span className="text-[11px] text-muted transition group-open:rotate-180">
                    ▾
                  </span>
                </summary>
                <ul className="mt-3 space-y-2.5">
                  {breakdown.components
                    .filter((component) => component.value !== null)
                    .map((component) => {
                      const pct = Math.round((component.value ?? 0) * 100);
                      return (
                        <li key={component.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-fg/90">{component.label}</span>
                            <span className="tabular-nums text-muted">{pct}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                            <div
                              className="h-full rounded-full bg-accent transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-muted">{component.detail}</p>
                        </li>
                      );
                    })}
                </ul>
              </details>
            ) : null}

            {/* Daily journal */}
            <section className="card fade-up p-4">
              <CardHeader
                icon={<NotebookPen className="h-3.5 w-3.5" />}
                title="Daily journal"
              />
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Auto-built from today&apos;s tasks, focus sessions and scratchpad notes.
              </p>
              <button
                type="button"
                onClick={() => void openJournal()}
                className="press mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-2 text-xs font-medium text-fg transition hover:border-accent/50 hover:text-accent"
              >
                Open today&apos;s journal
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>
          </div>
        </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

