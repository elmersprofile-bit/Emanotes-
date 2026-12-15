"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { ChevronLeft, ChevronRight, Gauge, Moon, Sparkles, Sunrise } from "lucide-react";
import { BacklogPanel } from "./backlog-panel";
import { Timeline } from "./timeline";
import type { ActiveDrag, PlannerDragData } from "./types";
import { PriorityBadge } from "@/components/ui/badges";
import { useNow } from "@/hooks/use-now";
import {
  addDaysKey,
  formatDayLabel,
  formatLongDate,
  formatTimeOfDay,
  fromDateKey,
  toDateKey,
  todayKey,
} from "@/lib/dates";
import { autoPlanDay } from "@/lib/focus-actions";
import {
  findDailyLog,
  getBacklogTasks,
  getPlannedMinutesOnDate,
  getUpcomingDeadlineTasks,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import { DAY_NAMES_SHORT, ENERGY_META, PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

function CapacityMeter({
  planned,
  available,
}: {
  planned: number;
  available: number;
}) {
  const ratio = available > 0 ? planned / available : 0;
  const over = available > 0 && planned > available;
  const nearlyFull = !over && ratio >= 0.85;
  const pct = Math.min(100, Math.round(ratio * 100));

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
        <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-muted">
          <Gauge className="h-3.5 w-3.5" />
          Capacity &amp; realism
        </span>
        <span
          className={cn(
            "font-semibold tabular-nums",
            over ? "text-red-400" : nearlyFull ? "text-amber-300" : "text-fg",
          )}
        >
          {formatMinutes(planned)} planned{" "}
          <span className="font-normal text-muted">
            / {formatMinutes(available)} available waking hours
          </span>
          {over ? (
            <span className="ml-2 inline-block rounded border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
              Over-scheduled
            </span>
          ) : null}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Planned time versus available waking hours"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-3"
      >
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            over
              ? "bg-gradient-to-r from-red-500 to-rose-400"
              : nearlyFull
                ? "bg-gradient-to-r from-amber-400 to-orange-400"
                : "bg-gradient-to-r from-accent to-accent-strong",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-[10px] text-muted">
        {available <= 0
          ? "Set your waking hours in Settings."
          : over
            ? `${formatMinutes(planned - available)} over your waking hours — move or drop a block.`
            : `${formatMinutes(Math.max(0, available - planned))} still free in your waking day.`}
      </p>
    </div>
  );
}

function DragPreview({ drag }: { drag: ActiveDrag }) {
  const task = useAppStore((s) => s.tasks.find((t) => t.id === drag.taskId));
  if (!task) return null;

  return (
    <div className="flex w-[260px] cursor-grabbing items-center gap-2.5 rounded-xl border border-accent/60 bg-surface-2 px-3 py-2 shadow-2xl shadow-black/70">
      <span
        className={cn(
          "h-8 w-1.5 shrink-0 rounded-full",
          PRIORITY_META[task.priority].bar,
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{task.title}</p>
        <p className="text-[11px] text-muted">
          {formatMinutes(drag.durationMinutes)} ·{" "}
          {ENERGY_META[task.energy].short}
          {drag.type === "block" ? " · moving block" : ""}
        </p>
      </div>
      <PriorityBadge priority={task.priority} />
    </div>
  );
}

export function PlannerView() {
  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const settings = useAppStore((s) => s.settings);
  const dailyLogs = useAppStore((s) => s.dailyLogs);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const selectedDate = useUiStore((s) => s.selectedDate);
  const setSelectedDate = useUiStore((s) => s.setSelectedDate);
  const setMorningOpen = useUiStore((s) => s.setMorningOpen);
  const setEveningOpen = useUiStore((s) => s.setEveningOpen);
  const showToast = useUiStore((s) => s.showToast);

  const now = useNow(30000);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [mobilePane, setMobilePane] = useState<"backlog" | "timeline">("backlog");
  const [autoPlanning, setAutoPlanning] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const backlog = useMemo(
    () => getBacklogTasks(tasks, blocks, selectedDate),
    [tasks, blocks, selectedDate],
  );
  const deadlineTasks = useMemo(
    () => getUpcomingDeadlineTasks(tasks, now, 7),
    [tasks, now],
  );

  const plannedMinutes = getPlannedMinutesOnDate(blocks, selectedDate);
  const availableMinutes = Math.max(
    0,
    settings.dayEndMinutes - settings.dayStartMinutes,
  );
  const today = todayKey(now);
  const todayLog = findDailyLog(dailyLogs, today);
  const dateLog = findDailyLog(dailyLogs, selectedDate);

  const weekDays = useMemo(() => {
    const base = fromDateKey(selectedDate);
    const start = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() - base.getDay(),
    );
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = toDateKey(date);
      return {
        key,
        dayNum: date.getDate(),
        weekday: date.getDay(),
        hasBlocks: blocks.some((b) => b.date === key),
      };
    });
  }, [selectedDate, blocks]);

  const handleAutoPlan = async () => {
    if (autoPlanning) return;
    setAutoPlanning(true);
    try {
      const count = await autoPlanDay(selectedDate);
      if (count > 0) setMobilePane("timeline");
    } finally {
      setAutoPlanning(false);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as PlannerDragData | undefined;
    const state = useAppStore.getState();
    const slot = state.settings.slotMinutes;

    if (data?.type === "backlog") {
      const task = state.tasks.find((t) => t.id === data.taskId);
      if (task) {
        const rounded = Math.max(
          slot,
          Math.ceil(task.estimateMinutes / slot) * slot,
        );
        setActiveDrag({
          type: "backlog",
          taskId: task.id,
          durationMinutes: rounded,
        });
      }
    } else if (data?.type === "block") {
      const block = state.blocks.find((b) => b.id === data.blockId);
      if (block) {
        setActiveDrag({
          type: "block",
          taskId: data.taskId,
          durationMinutes: block.durationMinutes,
        });
      }
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDrag(null);
    if (!over) return;

    const activeData = active.data.current as PlannerDragData | undefined;
    const overData = over.data.current as PlannerDragData | undefined;
    if (!activeData) return;

    const state = useAppStore.getState();

    if (activeData.type === "backlog") {
      const task = state.tasks.find((t) => t.id === activeData.taskId);
      if (!task) return;

      if (overData?.type === "slot") {
        const block = await state.scheduleTask(
          task.id,
          selectedDate,
          overData.minutes,
        );
        if (block) {
          showToast(
            `Scheduled “${task.title}” at ${formatTimeOfDay(block.startMinutes)} (${formatMinutes(block.durationMinutes)})`,
            "success",
          );
        }
        return;
      }

      if (overData?.type === "backlog" && overData.taskId !== activeData.taskId) {
        const ids = getBacklogTasks(state.tasks, state.blocks, selectedDate).map(
          (t) => t.id,
        );
        const oldIndex = ids.indexOf(activeData.taskId);
        const newIndex = ids.indexOf(overData.taskId);
        if (oldIndex !== -1 && newIndex !== -1) {
          await state.reorderBacklog(arrayMove(ids, oldIndex, newIndex));
        }
      }
      return;
    }

    if (activeData.type === "block" && overData?.type === "slot") {
      await state.moveBlock(activeData.blockId, overData.minutes, selectedDate);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-line/80 bg-surface/70 px-3 py-3 backdrop-blur-xl sm:px-4 sm:py-3.5 xl:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex shrink-0 items-center rounded-lg border border-line bg-surface-2">
              <button
                type="button"
                aria-label="Previous day"
                title="Previous day"
                onClick={() => setSelectedDate(addDaysKey(selectedDate, -1))}
                className="grid h-10 w-9 place-items-center rounded-l-lg text-muted transition hover:bg-surface-3 hover:text-fg sm:h-8 sm:w-8"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Jump to today"
                onClick={() => setSelectedDate(today)}
                className={cn(
                  "border-x border-line px-2.5 py-2 text-xs font-semibold transition hover:bg-surface-3 sm:py-1.5",
                  selectedDate === today ? "text-accent" : "text-fg",
                )}
              >
                {formatDayLabel(selectedDate, now)}
              </button>
              <button
                type="button"
                aria-label="Next day"
                title="Next day"
                onClick={() => setSelectedDate(addDaysKey(selectedDate, 1))}
                className="grid h-10 w-9 place-items-center rounded-r-lg text-muted transition hover:bg-surface-3 hover:text-fg sm:h-8 sm:w-8"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold leading-tight xl:text-lg">
                {formatLongDate(selectedDate)}
              </h2>
              <p className="hidden text-[11px] text-muted sm:block">Daily time-blocking planner</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAutoPlan()}
              disabled={autoPlanning || backlog.length === 0}
              title="Fill free slots with the highest-priority backlog tasks"
              className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-2 text-xs font-semibold text-accent transition hover:bg-accent/15 disabled:opacity-40 sm:py-1.5"
            >
              <Sparkles className={cn("h-3.5 w-3.5", autoPlanning && "animate-pulse")} />
              <span className="hidden sm:inline">Auto-plan day</span>
              <span className="sm:hidden">Auto-plan</span>
            </button>
            <div
              role="group"
              aria-label="Timeline slot size"
              className="flex items-center rounded-lg border border-line bg-surface-2 p-0.5 text-xs"
            >
              {([15, 30] as const).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => void updateSettings({ slotMinutes: slot })}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 font-medium transition sm:px-2 sm:py-1",
                    settings.slotMinutes === slot
                      ? "bg-surface-3 text-fg shadow-sm"
                      : "text-muted hover:text-fg",
                  )}
                >
                  {slot}m
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMorningOpen(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition sm:py-1.5",
                todayLog.morningPlanDone
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                  : "border-line bg-surface-2 text-fg hover:bg-surface-3",
              )}
              title="Morning planning ritual: review, deadlines, top 3"
            >
              <Sunrise className="h-3.5 w-3.5" />
              <span className="sm:hidden">Morning</span>
              <span className="hidden sm:inline">Morning plan</span>
              {todayLog.morningPlanDone ? (
                <span
                  aria-label="Done today"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                />
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setEveningOpen(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition sm:py-1.5",
                todayLog.eveningShutdownDone
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                  : "border-line bg-surface-2 text-fg hover:bg-surface-3",
              )}
              title="Evening shutdown ritual: review, hours, reflection"
            >
              <Moon className="h-3.5 w-3.5" />
              <span className="sm:hidden">Evening</span>
              <span className="hidden sm:inline">Evening shutdown</span>
              {todayLog.eveningShutdownDone ? (
                <span
                  aria-label="Done today"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                />
              ) : null}
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Days of this week"
          className="mt-3 flex items-center gap-1"
        >
          {weekDays.map((day) => {
            const active = day.key === selectedDate;
            return (
              <button
                key={day.key}
                type="button"
                onClick={() => setSelectedDate(day.key)}
                aria-pressed={active}
                aria-label={formatLongDate(day.key)}
                className={cn(
                  "relative flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] transition sm:max-w-14",
                  active
                    ? "border-accent/60 bg-accent/10 text-accent shadow-[0_0_24px_-12px_var(--color-accent)]"
                    : day.key === today
                      ? "border-line-strong bg-surface-2 text-fg"
                      : "border-line/60 bg-surface-2/40 text-muted hover:border-line-strong hover:bg-surface-2 hover:text-fg",
                )}
              >
                <span className="font-semibold uppercase leading-none opacity-70">
                  {DAY_NAMES_SHORT[day.weekday].slice(0, 1)}
                </span>
                <span className="text-sm font-bold leading-none tabular-nums">
                  {day.dayNum}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "absolute bottom-1 h-1 w-1 rounded-full",
                    day.hasBlocks ? "bg-accent" : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>

        <CapacityMeter planned={plannedMinutes} available={availableMinutes} />
      </header>

      <div
        role="tablist"
        aria-label="Planner panels"
        className="flex shrink-0 gap-1 border-b border-line bg-surface px-3 py-2 md:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "backlog"}
          onClick={() => setMobilePane("backlog")}
          className={cn(
            "flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition",
            mobilePane === "backlog"
              ? "bg-surface-3 text-fg"
              : "text-muted hover:text-fg",
          )}
        >
          Backlog
          <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[10px] tabular-nums text-muted">
            {backlog.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "timeline"}
          onClick={() => setMobilePane("timeline")}
          className={cn(
            "flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition",
            mobilePane === "timeline"
              ? "bg-surface-3 text-fg"
              : "text-muted hover:text-fg",
          )}
        >
          Timeline
          <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[10px] tabular-nums text-muted">
            {blocks.filter((b) => b.date === selectedDate).length}
          </span>
        </button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragEnd={(event) => void handleDragEnd(event)}
        onDragCancel={() => setActiveDrag(null)}
      >
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <BacklogPanel
            date={selectedDate}
            tasks={tasks}
            backlog={backlog}
            deadlineTasks={deadlineTasks}
            blocks={blocks}
            now={now}
            topThreeIds={dateLog.topThree}
            className={mobilePane === "backlog" ? "flex" : "hidden md:flex"}
            onScheduled={() => setMobilePane("timeline")}
          />
          <Timeline
            key={mobilePane}
            date={selectedDate}
            tasks={tasks}
            blocks={blocks}
            settings={settings}
            className={mobilePane === "timeline" ? "flex" : "hidden md:flex"}
          />
        </div>

        <DragOverlay dropAnimation={null}>
          {activeDrag ? <DragPreview drag={activeDrag} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
