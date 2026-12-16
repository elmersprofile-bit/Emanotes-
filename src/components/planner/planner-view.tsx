"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Gauge,
  ListTodo,
  Moon,
  MoreHorizontal,
  Sparkles,
  Sunrise,
} from "lucide-react";
import { BacklogPanel } from "./backlog-panel";
import { PlanFlow } from "./plan-flow";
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
import { autoPlanDay, scheduleTaskAtNextSlot } from "@/lib/focus-actions";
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
    <div className="mt-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
        <span className="flex items-center gap-1.5 font-medium text-muted">
          <Gauge className="h-3.5 w-3.5" />
          Day capacity
        </span>
        <span
          className={cn(
            "font-semibold tabular-nums",
            over ? "text-red-400" : nearlyFull ? "text-amber-300" : "text-fg",
          )}
        >
          {formatMinutes(planned)} planned{" "}
          <span className="font-normal text-muted">
            of {formatMinutes(available)} waking hours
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
            over ? "bg-red-400" : nearlyFull ? "bg-amber-400" : "bg-accent",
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

function WeekDayButton({
  day,
  selected,
  isToday,
  onSelect,
}: {
  day: { key: string; dayNum: number; weekday: number; hasBlocks: boolean };
  selected: boolean;
  isToday: boolean;
  onSelect: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${day.key}`,
    data: { type: "day", date: day.key },
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={formatLongDate(day.key)}
      className={cn(
        "relative flex h-12 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] transition",
        isOver
          ? "border-accent bg-accent/15 text-accent ring-1 ring-accent/50"
          : selected
            ? "border-accent/60 bg-accent/10 text-accent"
            : isToday
              ? "border-line-strong bg-surface-2/70 text-fg"
              : "border-line/60 bg-surface-2/30 text-muted hover:border-line-strong hover:bg-surface-2 hover:text-fg",
      )}
    >
      <span className="font-semibold uppercase leading-none opacity-70">
        {DAY_NAMES_SHORT[day.weekday].slice(0, 1)}
      </span>
      <span className="text-sm font-bold leading-none tabular-nums">{day.dayNum}</span>
      <span
        aria-hidden
        className={cn(
          "absolute bottom-1 h-1 w-1 rounded-full",
          day.hasBlocks ? "bg-accent" : "bg-transparent",
        )}
      />
    </button>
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
  const setView = useUiStore((s) => s.setView);
  const showToast = useUiStore((s) => s.showToast);

  const now = useNow(30000);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [pane, setPane] = useState<"plan" | "timeline" | "flow">("plan");
  const [autoPlanning, setAutoPlanning] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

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

  const showTimelineOnSmallScreens = () => {
    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(min-width: 1024px)").matches
    ) {
      setPane("timeline");
    }
  };

  const handleAutoPlan = async () => {
    if (autoPlanning) return;
    setAutoPlanning(true);
    try {
      const count = await autoPlanDay(selectedDate);
      if (count > 0) showTimelineOnSmallScreens();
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

    if (activeData.type === "block") {
      const block = state.blocks.find((b) => b.id === activeData.blockId);
      const task = state.tasks.find((t) => t.id === activeData.taskId);

      if (overData?.type === "slot") {
        await state.moveBlock(activeData.blockId, overData.minutes, selectedDate);
        return;
      }

      if (overData?.type === "day") {
        if (!block || overData.date === selectedDate) return;
        await state.moveBlock(activeData.blockId, block.startMinutes, overData.date);
        if (task) {
          showToast(
            `Moved “${task.title}” to ${formatDayLabel(overData.date, now)} at ${formatTimeOfDay(block.startMinutes)}.`,
            "success",
          );
        }
        return;
      }

      if (overData?.type === "unschedule" || overData?.type === "backlog") {
        await state.unscheduleTask(activeData.taskId);
        if (task) {
          showToast(`Moved “${task.title}” back to the backlog.`, "default");
        }
        return;
      }
      return;
    }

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

      if (overData?.type === "day") {
        const ok = await scheduleTaskAtNextSlot(task.id, overData.date);
        if (ok && overData.date === selectedDate) showTimelineOnSmallScreens();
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
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={(event) => void handleDragEnd(event)}
      onDragCancel={() => setActiveDrag(null)}
    >
    <div className="flex h-full min-h-0 flex-col">
      <header className="relative z-30 min-w-0 shrink-0 border-b border-line px-3 py-3 sm:px-4 sm:py-3.5 xl:px-6">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <div className="flex min-w-0 flex-1 basis-[220px] items-center gap-2.5">
            <div className="flex shrink-0 items-center rounded-xl border border-line bg-surface-2/70">
              <button
                type="button"
                aria-label="Previous day"
                title="Previous day"
                onClick={() => setSelectedDate(addDaysKey(selectedDate, -1))}
                className="grid h-10 w-10 place-items-center rounded-l-xl text-muted transition hover:bg-surface-3 hover:text-fg"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Jump to today"
                onClick={() => setSelectedDate(today)}
                className={cn(
                  "border-x border-line px-3 py-2 text-xs font-semibold transition hover:bg-surface-3",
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
                className="grid h-10 w-10 place-items-center rounded-r-xl text-muted transition hover:bg-surface-3 hover:text-fg"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold leading-tight xl:text-lg">
                {formatLongDate(selectedDate)}
              </h1>
            </div>
          </div>

          <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAutoPlan()}
              disabled={autoPlanning || backlog.length === 0}
              title="Fill free slots with the highest-priority backlog tasks"
              className="press btn-primary inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition hover:brightness-105 disabled:opacity-40"
            >
              <Sparkles className={cn("h-3.5 w-3.5", autoPlanning && "animate-pulse")} />
              <span className="hidden sm:inline">Auto-plan day</span>
              <span className="sm:hidden">Auto-plan</span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="More planner options"
                title="More options"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2/50 px-3 text-xs font-medium text-fg transition hover:border-line-strong"
              >
                <MoreHorizontal className="h-4 w-4" />
                <span className="hidden sm:inline">More</span>
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  className="content-anim absolute right-0 top-[calc(100%+0.4rem)] z-40 w-60 rounded-xl border border-line-strong bg-surface p-1.5 shadow-2xl shadow-black/60"
                >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setMorningOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-fg transition hover:bg-surface-2"
                    >
                      <Sunrise className="h-3.5 w-3.5 text-amber-300" />
                      <span className="flex-1">Morning plan</span>
                      {todayLog.morningPlanDone ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : null}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setEveningOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-fg transition hover:bg-surface-2"
                    >
                      <Moon className="h-3.5 w-3.5 text-indigo-300" />
                      <span className="flex-1">Evening shutdown</span>
                      {todayLog.eveningShutdownDone ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : null}
                    </button>
                    <div className="my-1.5 border-t border-line" />
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                      <span className="text-[11px] text-muted">Timeline slot</span>
                      <div
                        role="group"
                        aria-label="Timeline slot size"
                        className="flex items-center rounded-lg border border-line bg-surface-2 p-0.5 text-[11px]"
                      >
                        {([15, 30] as const).map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => void updateSettings({ slotMinutes: slot })}
                            className={cn(
                              "rounded-md px-2 py-1 font-medium transition",
                              settings.slotMinutes === slot
                                ? "bg-surface-3 text-fg"
                                : "text-muted hover:text-fg",
                            )}
                          >
                            {slot}m
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="my-1.5 border-t border-line" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setView("tasks");
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-fg transition hover:bg-surface-2"
                    >
                      <ListTodo className="h-3.5 w-3.5 text-muted" />
                      Open task list
                    </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div
          role="group"
          aria-label="Days of this week"
          className="mt-3 grid min-w-0 max-w-[420px] grid-cols-7 gap-1"
        >
          {weekDays.map((day) => (
            <WeekDayButton
              key={day.key}
              day={day}
              selected={day.key === selectedDate}
              isToday={day.key === today}
              onSelect={() => setSelectedDate(day.key)}
            />
          ))}
        </div>

        <CapacityMeter planned={plannedMinutes} available={availableMinutes} />
      </header>

      <div
        role="tablist"
        aria-label="Planner panels"
        className="flex min-w-0 shrink-0 gap-1 overflow-x-auto border-b border-line px-3 py-2 no-scrollbar sm:px-4"
      >
        {([
          { id: "plan", label: "Plan" },
          { id: "timeline", label: "Timeline" },
          { id: "flow", label: "Flow" },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={pane === item.id}
            onClick={() => setPane(item.id)}
            className={cn(
              "flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition sm:flex-none",
              pane === item.id
                ? "bg-surface-3 text-fg"
                : "text-muted hover:bg-surface-2/60 hover:text-fg",
            )}
          >
            {item.label}
            {item.id === "plan" ? (
              <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] tabular-nums text-muted">
                {tasks.filter((t) => t.status !== "done").length}
              </span>
            ) : item.id === "timeline" ? (
              <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] tabular-nums text-muted">
                {blocks.filter((b) => b.date === selectedDate).length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
          <BacklogPanel
            date={selectedDate}
            tasks={tasks}
            backlog={backlog}
            deadlineTasks={deadlineTasks}
            blocks={blocks}
            now={now}
            topThreeIds={dateLog.topThree}
            className={pane === "plan" ? "flex" : "hidden"}
            onScheduled={showTimelineOnSmallScreens}
            blockDragging={activeDrag?.type === "block"}
          />
          {pane !== "flow" ? (
            <Timeline
              key={pane === "timeline" ? "timeline" : "plan"}
              date={selectedDate}
              tasks={tasks}
              blocks={blocks}
              settings={settings}
              className={cn(
                pane === "timeline" ? "flex" : "hidden",
                pane === "plan" && "lg:flex",
              )}
            />
          ) : null}
          {pane === "flow" ? <PlanFlow date={selectedDate} now={now} /> : null}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeDrag ? <DragPreview drag={activeDrag} /> : null}
        </DragOverlay>
      </div>
    </DndContext>
  );
}
