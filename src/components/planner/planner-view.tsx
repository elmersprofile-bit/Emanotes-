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
import { ChevronLeft, ChevronRight, Gauge, Moon, Sunrise } from "lucide-react";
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
  todayKey,
} from "@/lib/dates";
import {
  findDailyLog,
  getBacklogTasks,
  getPlannedMinutesOnDate,
  getUpcomingDeadlineTasks,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import { ENERGY_META, PRIORITY_META } from "@/lib/ui";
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
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
      >
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            over ? "bg-red-500" : nearlyFull ? "bg-amber-400" : "bg-accent",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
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
      <header className="shrink-0 border-b border-line bg-surface px-4 py-3.5 xl:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex shrink-0 items-center rounded-lg border border-line bg-surface-2">
              <button
                type="button"
                aria-label="Previous day"
                title="Previous day"
                onClick={() => setSelectedDate(addDaysKey(selectedDate, -1))}
                className="grid h-8 w-8 place-items-center rounded-l-lg text-muted transition hover:bg-surface-3 hover:text-fg"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Jump to today"
                onClick={() => setSelectedDate(today)}
                className={cn(
                  "border-x border-line px-2.5 py-1.5 text-xs font-semibold transition hover:bg-surface-3",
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
                className="grid h-8 w-8 place-items-center rounded-r-lg text-muted transition hover:bg-surface-3 hover:text-fg"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold leading-tight xl:text-lg">
                {formatLongDate(selectedDate)}
              </h2>
              <p className="text-[11px] text-muted">Daily time-blocking planner</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                    "rounded-md px-2 py-1 font-medium transition",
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
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                todayLog.morningPlanDone
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                  : "border-line bg-surface-2 text-fg hover:bg-surface-3",
              )}
              title="Morning planning ritual: review, deadlines, top 3"
            >
              <Sunrise className="h-3.5 w-3.5" />
              Morning plan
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
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                todayLog.eveningShutdownDone
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                  : "border-line bg-surface-2 text-fg hover:bg-surface-3",
              )}
              title="Evening shutdown ritual: review, hours, reflection"
            >
              <Moon className="h-3.5 w-3.5" />
              Evening shutdown
              {todayLog.eveningShutdownDone ? (
                <span
                  aria-label="Done today"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                />
              ) : null}
            </button>
          </div>
        </div>

        <CapacityMeter planned={plannedMinutes} available={availableMinutes} />
      </header>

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
          />
          <Timeline
            date={selectedDate}
            tasks={tasks}
            blocks={blocks}
            settings={settings}
          />
        </div>

        <DragOverlay dropAnimation={null}>
          {activeDrag ? <DragPreview drag={activeDrag} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
