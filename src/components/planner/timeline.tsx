"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CalendarClock, CheckCircle2, Clock3, GripVertical, Play, X } from "lucide-react";
import { EnergyBadge } from "@/components/ui/badges";
import { useNow } from "@/hooks/use-now";
import { formatTimeOfDay, todayKey } from "@/lib/dates";
import { startFocus } from "@/lib/focus-actions";
import {
  getBlocksOnDate,
  getPlannedMinutesOnDate,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { Settings, Task, TimeBlock } from "@/lib/types";
import { ENERGY_META, PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { clamp, cn, formatMinutes } from "@/lib/utils";

const LABEL_WIDTH = 64;

interface TimelineProps {
  date: string;
  tasks: Task[];
  blocks: TimeBlock[];
  settings: Settings;
  className?: string;
}

function SlotRow({
  minutes,
  cellHeight,
}: {
  minutes: number;
  cellHeight: number;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot:${minutes}`,
    data: { type: "slot", minutes },
  });
  const isHour = minutes % 60 === 0;

  return (
    <div ref={setNodeRef} style={{ height: cellHeight }} className="relative flex">
      <div className="w-16 shrink-0 select-none pr-2 text-right text-[10px] leading-none text-muted/80">
        {isHour ? (
          <span className="tabular-nums">{formatTimeOfDay(minutes)}</span>
        ) : null}
      </div>
      <div
        className={cn("flex-1 border-t", isHour ? "border-line" : "border-line/40")}
      />
      {isOver ? (
        <div
          style={{ left: LABEL_WIDTH, right: 6 }}
          className="pointer-events-none absolute inset-y-0 rounded-md border border-accent/60 bg-accent/10"
        />
      ) : null}
    </div>
  );
}

function TimelineBlock({
  block,
  task,
  slot,
  cellHeight,
  isCurrent,
}: {
  block: TimeBlock;
  task: Task;
  slot: number;
  cellHeight: number;
  isCurrent: boolean;
}) {
  const openTask = useUiStore((s) => s.openTask);
  const unscheduleTask = useAppStore((s) => s.unscheduleTask);
  const resizeBlock = useAppStore((s) => s.resizeBlock);

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `block:${block.id}`,
    data: {
      type: "block",
      blockId: block.id,
      taskId: task.id,
      startMinutes: block.startMinutes,
    },
  });

  const [resizePreview, setResizePreview] = useState<number | null>(null);
  const resizing = resizePreview !== null;
  const duration = resizing ? (resizePreview as number) : block.durationMinutes;

  const top = (block.startMinutes / slot) * cellHeight;
  const height = Math.max(cellHeight - 2, (duration / slot) * cellHeight - 2);
  const isDone = task.status === "done";
  const compact = height < 44;

  const handleResizePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const startY = event.clientY;
    const startDuration = block.durationMinutes;
    const maxDuration = 1440 - block.startMinutes;
    setResizePreview(startDuration);

    const toDuration = (clientY: number) => {
      const deltaMinutes = ((clientY - startY) / cellHeight) * slot;
      const snapped = Math.round((startDuration + deltaMinutes) / slot) * slot;
      return clamp(Math.max(slot, snapped), slot, maxDuration);
    };

    const onMove = (ev: PointerEvent) => {
      setResizePreview(toDuration(ev.clientY));
    };

    const finish = (ev: PointerEvent, commit: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      setResizePreview(null);
      if (!commit) return;
      const finalDuration = toDuration(ev.clientY);
      if (finalDuration !== block.durationMinutes) {
        void resizeBlock(block.id, finalDuration);
      }
    };

    const onUp = (ev: PointerEvent) => finish(ev, true);
    const onCancel = (ev: PointerEvent) => finish(ev, false);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  return (
    <div
      ref={setNodeRef}
      style={{ top, height, left: LABEL_WIDTH + 4, right: 10 }}
      className={cn(
        "pointer-events-auto absolute",
        isDragging && "z-20 opacity-30",
        resizing && "z-20",
      )}
    >
      <div
        className={cn(
          "group relative flex h-full w-full flex-col overflow-hidden rounded-lg border shadow-sm transition-colors",
          isDone
            ? "border-emerald-500/25 bg-emerald-500/5"
            : isCurrent
              ? "border-accent/60 bg-accent/[0.08] shadow-[0_0_24px_-10px_var(--color-accent)]"
              : "border-line-strong bg-surface-2 hover:border-accent/50",
          resizing && "ring-1 ring-accent/60",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 w-1.5",
            PRIORITY_META[task.priority].bar,
          )}
        />

        <div
          {...attributes}
          {...listeners}
          role="button"
          tabIndex={0}
          aria-label={`${task.title}. Drag with a mouse to move the block. Press Enter to open the task.`}
          onClick={(e) => {
            if (e.defaultPrevented) return;
            openTask(task.id);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") openTask(task.id);
          }}
          className="flex h-full min-w-0 cursor-grab touch-pan-y flex-col justify-center overflow-hidden py-0.5 pl-3.5 pr-9 active:cursor-grabbing"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {isDone ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : null}
            <span
              className={cn(
                "truncate text-xs font-semibold leading-tight",
                isDone && "text-muted line-through",
              )}
            >
              {task.title}
            </span>
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 overflow-hidden text-[10px] tabular-nums text-muted">
            <span className="truncate">
              {formatTimeOfDay(block.startMinutes)} –{" "}
              {formatTimeOfDay(block.startMinutes + duration)}
            </span>
            <span className="shrink-0 text-muted/50">·</span>
            <span className="shrink-0">{formatMinutes(duration)}</span>
            {!compact ? (
              <span
                title={ENERGY_META[task.energy].label}
                className={cn(
                  "ml-0.5 hidden h-1.5 w-1.5 shrink-0 rounded-full lg:inline-block",
                  ENERGY_META[task.energy].dot,
                )}
              />
            ) : null}
            {!compact ? (
              <EnergyBadge
                energy={task.energy}
                compact
                className="ml-0.5 hidden xl:inline-flex"
              />
            ) : null}
          </div>
        </div>

        {/* Quick actions (hover pointer devices) */}
        <div className="absolute right-1 top-1 z-10 hidden items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:flex">
          {!isDone ? (
            <button
              type="button"
              title="Start focus on this task"
              aria-label={`Start focus on ${task.title}`}
              onClick={(e) => {
                e.stopPropagation();
                startFocus(task.id, "countdown");
              }}
              className="grid h-5 w-5 place-items-center rounded bg-surface-3/90 text-muted transition hover:bg-accent/20 hover:text-accent"
            >
              <Play className="h-2.5 w-2.5" fill="currentColor" />
            </button>
          ) : null}
          <button
            type="button"
            title="Unschedule block"
            aria-label={`Unschedule ${task.title}`}
            onClick={(e) => {
              e.stopPropagation();
              void unscheduleTask(task.id);
            }}
            className="grid h-5 w-5 place-items-center rounded bg-surface-3/90 text-muted transition hover:bg-red-500/20 hover:text-red-300"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        {/* Touch drag handle: keeps block bodies free for scrolling the timeline. */}
        <button
          type="button"
          {...attributes}
          {...listeners}
          title="Drag to move this block"
          aria-label={`Move block for ${task.title}`}
          className="absolute right-1 top-1 z-10 hidden h-7 w-7 cursor-grab touch-none place-items-center rounded bg-surface-3/80 text-muted transition hover:text-fg active:cursor-grabbing [@media(hover:none)]:grid"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        {/* Resize handle */}
        <button
          type="button"
          title="Drag to resize — updates the task estimate"
          aria-label={`Resize block for ${task.title}`}
          onPointerDown={handleResizePointerDown}
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-0 bottom-0 flex h-2 cursor-ns-resize touch-none items-end justify-center focus:outline-none [@media(hover:none)]:h-4"
        >
          <span
            className={cn(
              "mb-px h-1 w-8 rounded-full transition-colors sm:h-0.5 sm:w-7",
              resizing ? "bg-accent" : "bg-line-strong/70 group-hover:bg-line-strong",
            )}
          />
        </button>
      </div>
    </div>
  );
}

export function Timeline({ date, tasks, blocks, settings, className }: TimelineProps) {
  const now = useNow(60000);
  const slot = settings.slotMinutes;
  const cellHeight = slot === 15 ? 30 : 44;
  const slotCount = 1440 / slot;
  const totalHeight = slotCount * cellHeight;

  const slots = useMemo(
    () => Array.from({ length: slotCount }, (_, i) => i * slot),
    [slotCount, slot],
  );
  const dayBlocks = useMemo(() => getBlocksOnDate(blocks, date), [blocks, date]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const planned = getPlannedMinutesOnDate(blocks, date);

  const scrollRef = useRef<HTMLDivElement>(null);
  const isToday = date === todayKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTop = (nowMinutes / slot) * cellHeight;

  const scrollToNow = () => {
    const el = scrollRef.current;
    if (!el) return;
    const current = new Date();
    const minutes = current.getHours() * 60 + current.getMinutes();
    const top = Math.max(0, (minutes / slot) * cellHeight - el.clientHeight / 3);
    el.scrollTo({ top, behavior: "smooth" });
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const current = new Date();
    let targetMinutes = 8 * 60 - 20;
    if (date === todayKey(current)) {
      targetMinutes =
        current.getHours() * 60 + current.getMinutes() - 90;
    }
    const top = Math.max(0, (targetMinutes / slot) * cellHeight);
    el.scrollTo({ top, behavior: "auto" });
  }, [date, slot, cellHeight]);

  return (
    <section
      className={cn(
        "min-h-0 min-w-0 flex-1 flex-col bg-transparent",
        className ?? "flex",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line/70 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="shrink-0 font-semibold uppercase tracking-wider text-muted">
            Timeline
          </span>
          <span className="hidden truncate text-[11px] text-muted/80 md:inline">
            Drag tasks onto a slot · drag blocks to move · resize from the bottom edge
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isToday ? (
            <button
              type="button"
              onClick={scrollToNow}
              title="Scroll to the current time"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 text-[11px] font-medium text-red-300 transition hover:bg-red-500/15"
            >
              <Clock3 className="h-3 w-3" />
              Now
            </button>
          ) : null}
          <span className="text-[11px] tabular-nums text-muted">
            {dayBlocks.length} block{dayBlocks.length === 1 ? "" : "s"} ·{" "}
            {formatMinutes(planned)}
          </span>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="scroll-thin relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      >
        <div className="relative" style={{ height: totalHeight, minWidth: 280 }}>
          {/* Off-hours shading */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 z-0 bg-white/[0.015]"
            style={{
              height: (settings.dayStartMinutes / slot) * cellHeight,
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 z-0 bg-white/[0.015]"
            style={{
              top: (settings.dayEndMinutes / slot) * cellHeight,
              height: totalHeight - (settings.dayEndMinutes / slot) * cellHeight,
            }}
          />

          {slots.map((minutes) => (
            <SlotRow key={minutes} minutes={minutes} cellHeight={cellHeight} />
          ))}

          {/* Scheduled blocks */}
          <div className="pointer-events-none absolute inset-0 z-10">
            {dayBlocks.map((block) => {
              const task = taskById.get(block.taskId);
              if (!task) return null;
              return (
                <TimelineBlock
                  key={block.id}
                  block={block}
                  task={task}
                  slot={slot}
                  cellHeight={cellHeight}
                  isCurrent={
                    isToday &&
                    task.status !== "done" &&
                    block.startMinutes <= nowMinutes &&
                    block.startMinutes + block.durationMinutes > nowMinutes
                  }
                />
              );
            })}
          </div>

          {/* Current-time indicator */}
          {isToday ? (
            <div
              aria-hidden
              className="pointer-events-none absolute z-30 flex items-center"
              style={{ top: nowTop, left: LABEL_WIDTH - 2, right: 4 }}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.9)]" />
              <span className="h-px flex-1 bg-red-500/80" />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
