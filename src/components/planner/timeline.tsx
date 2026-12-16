"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import {
  CalendarClock,
  CalendarOff,
  CheckCircle2,
  Clock3,
  ExternalLink,
  GripVertical,
  Minus,
  Pencil,
  Play,
  Plus,
} from "lucide-react";
import { PlannerMenu, type PlannerMenuItem } from "./planner-menu";
import { EnergyBadge, PriorityBadge } from "@/components/ui/badges";
import { useNow } from "@/hooks/use-now";
import { minutesToHHMM, todayKey } from "@/lib/dates";
import { startFocus } from "@/lib/focus-actions";
import {
  getBlocksOnDate,
  getPlannedMinutesOnDate,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import {
  packTimelineColumns,
  type TimelineColumnPlacement,
} from "@/lib/timeline-layout";
import type { Settings, Task, TimeBlock } from "@/lib/types";
import { ENERGY_META, PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { clamp, cn, formatMinutes } from "@/lib/utils";

const LABEL_WIDTH = 64;
const COLUMN_GAP = 4;
const MIN_BLOCK_HEIGHT = 20;

type BlockDensity = "short" | "medium" | "full";

function densityFor(durationMinutes: number): BlockDensity {
  if (durationMinutes <= 15) return "short";
  if (durationMinutes <= 30) return "medium";
  return "full";
}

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
  const isHalfHour = minutes % 60 === 30;

  return (
    <div ref={setNodeRef} style={{ height: cellHeight }} className="relative flex">
      <div aria-hidden className="w-16 shrink-0" />
      <div
        className={cn(
          "min-w-0 flex-1 border-t",
          isHour
            ? "border-line"
            : isHalfHour
              ? "border-line/55"
              : "border-dashed border-line/35",
        )}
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
  placement,
  projectColor,
  projectName,
}: {
  block: TimeBlock;
  task: Task;
  slot: number;
  cellHeight: number;
  isCurrent: boolean;
  placement: TimelineColumnPlacement;
  projectColor: string | null;
  projectName: string | null;
}) {
  const openTask = useUiStore((s) => s.openTask);
  const unscheduleTask = useAppStore((s) => s.unscheduleTask);
  const resizeBlock = useAppStore((s) => s.resizeBlock);
  const updateTask = useAppStore((s) => s.updateTask);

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
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const editDoneRef = useRef(false);

  const { column, columnCount } = placement;
  const top = (block.startMinutes / slot) * cellHeight;
  const height = Math.max(MIN_BLOCK_HEIGHT, (duration / slot) * cellHeight - 2);
  const density = densityFor(duration);
  const dense = height < 34;
  const showThirdRow = density === "full" && height >= 62;
  const isDone = task.status === "done";

  const startEdit = () => {
    editDoneRef.current = false;
    setTitleDraft(task.title);
    setEditing(true);
  };

  const commitTitle = () => {
    if (editDoneRef.current) return;
    editDoneRef.current = true;
    const title = titleDraft.trim();
    setEditing(false);
    if (title && title !== task.title) {
      void updateTask(task.id, { title });
    }
  };

  const cancelTitle = () => {
    editDoneRef.current = true;
    setEditing(false);
    setTitleDraft(task.title);
  };

  const canGrow = block.startMinutes + block.durationMinutes + slot <= 1440;
  const canShrink = block.durationMinutes > slot;

  const blockMenuItems: PlannerMenuItem[] = [
    {
      label: "Edit title",
      icon: <Pencil className="h-3.5 w-3.5" />,
      onSelect: startEdit,
    },
    {
      label: "Open task details",
      icon: <ExternalLink className="h-3.5 w-3.5" />,
      onSelect: () => openTask(task.id),
    },
    {
      label: "Start focus",
      icon: <Play className="h-3.5 w-3.5" fill="currentColor" />,
      disabled: isDone,
      separatorBefore: true,
      onSelect: () => {
        startFocus(task.id, "countdown");
      },
    },
    {
      label: `Add ${slot} min`,
      icon: <Plus className="h-3.5 w-3.5" />,
      disabled: !canGrow,
      onSelect: () => void resizeBlock(block.id, block.durationMinutes + slot),
    },
    {
      label: `Remove ${slot} min`,
      icon: <Minus className="h-3.5 w-3.5" />,
      disabled: !canShrink,
      onSelect: () => void resizeBlock(block.id, block.durationMinutes - slot),
    },
    {
      label: "Unschedule",
      icon: <CalendarOff className="h-3.5 w-3.5" />,
      danger: true,
      separatorBefore: true,
      onSelect: () => void unscheduleTask(task.id),
    },
  ];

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
      style={{
        top,
        height,
        left: `${(column / columnCount) * 100}%`,
        width: `${100 / columnCount}%`,
      }}
      data-column={column}
      data-columns={columnCount}
      data-density={density}
      data-state={isDone ? "completed" : isCurrent ? "in-progress" : "scheduled"}
      className={cn(
        "group/block pointer-events-auto absolute hover:z-30 focus-within:z-30",
        isDragging && "z-20 opacity-40",
        resizing && "z-20",
      )}
    >
      <div
        className="relative h-full w-full"
        style={{
          width:
            columnCount > 1 && column < columnCount - 1
              ? `calc(100% - ${COLUMN_GAP}px)`
              : "100%",
        }}
      >
        <div
          className={cn(
            "relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-lg border transition-colors",
            isDone
              ? "border-emerald-500/25 bg-surface-2 opacity-60"
              : isCurrent
                ? "border-accent/70 bg-surface-2"
                : "border-line-strong bg-surface-2 hover:border-accent/50",
            (resizing || isDragging) && "ring-1 ring-accent/60",
          )}
        >
          {isCurrent && !isDone ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-accent/[0.08]"
            />
          ) : null}
          {/* Left accent bar: project color when the task is in a project, else priority. */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-y-0 left-0 z-[1] w-1 rounded-l-[7px]",
              !projectColor && PRIORITY_META[task.priority].bar,
            )}
            style={projectColor ? { backgroundColor: projectColor } : undefined}
          />

          <div
            {...attributes}
            {...listeners}
            role="button"
            tabIndex={0}
            aria-label={`${task.title}. ${minutesToHHMM(block.startMinutes)} to ${minutesToHHMM(block.startMinutes + duration)}. Press Enter to open the task.`}
            onClick={(e) => {
              if (e.defaultPrevented) return;
              openTask(task.id);
            }}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openTask(task.id);
              }
            }}
            className={cn(
              "relative flex h-full min-w-0 cursor-grab touch-pan-y flex-col justify-center overflow-hidden pl-2.5 active:cursor-grabbing",
              dense
                ? "py-0 pr-7 [@media(hover:none)]:pr-12"
                : "py-1 pr-8 [@media(hover:none)]:pr-14",
            )}
          >
            {editing ? (
              <input
                autoFocus
                value={titleDraft}
                aria-label={`Edit block title for ${task.title}`}
                onChange={(event) => setTitleDraft(event.target.value)}
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
                onFocus={(event) => event.currentTarget.select()}
                onBlur={commitTitle}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitTitle();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    cancelTitle();
                  }
                }}
                className={cn(
                  "w-full min-w-0 rounded-md border border-accent/60 bg-surface px-1.5 py-0 font-semibold text-fg outline-none",
                  dense ? "h-5 text-[11px]" : "h-6 text-xs",
                )}
              />
            ) : (
              <div className="flex min-w-0 items-center gap-1.5">
                {isDone ? (
                  <CheckCircle2
                    className={cn(
                      "shrink-0 text-emerald-400",
                      dense ? "h-3 w-3" : "h-3.5 w-3.5",
                    )}
                  />
                ) : null}
                {isCurrent && !isDone ? (
                  <span
                    aria-hidden
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                    style={{ boxShadow: "0 0 6px var(--color-accent)" }}
                  />
                ) : null}
                <span
                  title={task.title}
                  className={cn(
                    "min-w-0 flex-1 truncate font-semibold leading-tight",
                    dense ? "text-[11px]" : "text-xs",
                    isDone && "text-muted line-through",
                  )}
                >
                  {task.title}
                </span>
                {density === "short" ? (
                  <span className="hidden shrink-0 rounded bg-surface-3 px-1 py-0.5 text-[9px] font-medium leading-none tabular-nums text-muted group-focus-within/block:inline-block group-hover/block:inline-block">
                    {formatMinutes(duration)}
                  </span>
                ) : null}
              </div>
            )}

            {!editing && density !== "short" ? (
              <div className="mt-0.5 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[10px] leading-none tabular-nums text-muted">
                <span className="min-w-0 truncate">
                  {minutesToHHMM(block.startMinutes)} –{" "}
                  {minutesToHHMM(block.startMinutes + duration)}
                </span>
                <span aria-hidden className="shrink-0 text-muted/40">
                  ·
                </span>
                <span className="shrink-0">{formatMinutes(duration)}</span>
                {density === "medium" ? (
                  <>
                    <span
                      aria-hidden
                      className={cn(
                        "ml-0.5 h-1.5 w-1.5 shrink-0 rounded-full",
                        ENERGY_META[task.energy].dot,
                      )}
                    />
                    {task.tags[0] && columnCount === 1 ? (
                      <span className="min-w-0 truncate text-muted/70">
                        #{task.tags[0]}
                      </span>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : null}

            {!editing && showThirdRow ? (
              <div className="mt-1 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap">
                <PriorityBadge
                  priority={task.priority}
                  className="px-1 py-0 text-[9px] leading-[14px]"
                />
                {task.tags[0] ? (
                  <span className="min-w-0 truncate text-[10px] leading-none text-muted">
                    #{task.tags[0]}
                  </span>
                ) : projectName ? (
                  <span className="min-w-0 truncate text-[10px] leading-none text-muted">
                    {projectName}
                  </span>
                ) : null}
                <EnergyBadge
                  energy={task.energy}
                  compact
                  className="ml-auto hidden shrink-0 px-1 py-0 text-[9px] leading-[14px] xl:inline-flex"
                />
              </div>
            ) : null}
          </div>

          {/* Resize handle: subtle centered pill, larger touch hit area. */}
          <button
            type="button"
            title="Drag to resize — updates the task estimate"
            aria-label={`Resize block for ${task.title}`}
            onPointerDown={handleResizePointerDown}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "absolute inset-x-0 bottom-0 z-10 flex cursor-ns-resize touch-none items-end justify-center focus:outline-none",
              dense ? "h-2 [@media(hover:none)]:h-3" : "h-2.5 [@media(hover:none)]:h-4",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "mb-px h-1 w-6 rounded-full transition-colors",
                resizing
                  ? "bg-accent"
                  : "bg-line-strong opacity-60 group-focus-within/block:opacity-100 group-hover/block:opacity-100",
              )}
            />
          </button>
        </div>

        {/* Overlay controls stay outside the clipped card so the menu and halos are reachable. */}
        <div
          className={cn(
            "absolute right-0.5 z-20 flex items-center gap-0.5",
            dense ? "top-1/2 -translate-y-1/2" : "top-1",
          )}
        >
          <button
            type="button"
            {...attributes}
            {...listeners}
            title="Drag to move this block"
            aria-label={`Move block for ${task.title}`}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "touch-halo relative hidden cursor-grab touch-none place-items-center rounded-md bg-surface-3/80 text-muted transition hover:bg-surface-3 hover:text-fg active:cursor-grabbing group-focus-within/block:grid group-hover/block:grid [@media(hover:none)]:grid",
              dense ? "h-5 w-5 touch-halo-sm" : "h-6 w-6",
            )}
          >
            <GripVertical className={dense ? "h-3 w-3" : "h-3.5 w-3.5"} />
          </button>
          <PlannerMenu
            portal
            label={`Options for ${task.title}`}
            items={blockMenuItems}
            buttonClassName={cn(
              "touch-halo rounded-md bg-surface-3/80 text-muted hover:bg-surface-3 hover:text-fg",
              dense ? "h-5 w-5 touch-halo-sm" : "h-6 w-6",
            )}
          />
        </div>
      </div>
    </div>
  );
}

export function Timeline({ date, tasks, blocks, settings, className }: TimelineProps) {
  const projects = useAppStore((s) => s.projects);
  const now = useNow(60000);
  const slot = settings.slotMinutes;
  const cellHeight = slot === 15 ? 32 : 56;
  const slotCount = 1440 / slot;
  const totalHeight = slotCount * cellHeight;

  const slots = useMemo(
    () => Array.from({ length: slotCount }, (_, i) => i * slot),
    [slotCount, slot],
  );
  const hourLabels = useMemo(() => Array.from({ length: 24 }, (_, hour) => hour * 60), []);
  const dayBlocks = useMemo(() => getBlocksOnDate(blocks, date), [blocks, date]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );

  const columnLayout = useMemo(() => {
    const visible = dayBlocks.filter((block) => taskById.has(block.taskId));
    return packTimelineColumns(
      visible.map((block) => ({
        id: block.id,
        startMinutes: block.startMinutes,
        durationMinutes: block.durationMinutes,
      })),
    );
  }, [dayBlocks, taskById]);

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
        "min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-transparent",
        className ?? "flex",
      )}
    >
      <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="shrink-0 font-medium text-fg">Timeline</span>
          <span className="hidden min-w-0 truncate text-[11px] text-muted lg:inline">
            Drag tasks onto a slot. Drag blocks to move or drop them on a day. Resize from the bottom. Open the three-dot menu for block actions.
          </span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {isToday ? (
            <button
              type="button"
              onClick={scrollToNow}
              title="Jump to the current time"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2 text-[11px] font-medium text-accent transition hover:bg-accent/15"
            >
              <Clock3 className="h-3 w-3" />
              Now
            </button>
          ) : null}
          <span className="whitespace-nowrap text-[11px] tabular-nums text-muted">
            {dayBlocks.length} block{dayBlocks.length === 1 ? "" : "s"} ·{" "}
            {formatMinutes(planned)}
          </span>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="scroll-thin relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
      >
        <div className="relative w-full min-w-0" style={{ height: totalHeight }}>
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

          {/* Hour-label gutter: pinned to the left edge above the grid lines. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-16 select-none border-r border-line/50 bg-bg"
          >
            {hourLabels.map((minutes) => (
              <span
                key={minutes}
                style={{ top: Math.max(0, (minutes / slot) * cellHeight - 6) }}
                className="absolute right-2 text-[10px] font-medium leading-none tabular-nums text-muted/80"
              >
                {minutesToHHMM(minutes)}
              </span>
            ))}
          </div>

          {/* Scheduled blocks */}
          <div
            className="pointer-events-none absolute inset-y-0 right-2.5 z-10"
            style={{ left: LABEL_WIDTH + 4 }}
          >
            {dayBlocks.map((block) => {
              const task = taskById.get(block.taskId);
              if (!task) return null;
              const project = task.projectId ? projectById.get(task.projectId) : undefined;
              return (
                <TimelineBlock
                  key={block.id}
                  block={block}
                  task={task}
                  slot={slot}
                  cellHeight={cellHeight}
                  placement={columnLayout.get(block.id) ?? { column: 0, columnCount: 1 }}
                  projectColor={project?.color ?? null}
                  projectName={project?.name ?? null}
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

          {/* Current-time indicator: glowing accent time pill in the gutter and a 2px line across the day. */}
          {isToday ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 z-40"
              style={{ top: nowTop }}
            >
              <span className="absolute left-0 flex w-16 -translate-y-1/2 justify-end pr-1">
                <span
                  className="whitespace-nowrap rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-bold leading-none tabular-nums text-black"
                  style={{
                    boxShadow:
                      "0 0 10px color-mix(in srgb, var(--color-accent) 65%, transparent)",
                  }}
                >
                  {minutesToHHMM(nowMinutes)}
                </span>
              </span>
              <span
                className="absolute left-16 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-accent"
                style={{
                  boxShadow:
                    "0 0 8px color-mix(in srgb, var(--color-accent) 70%, transparent)",
                }}
              />
              <span
                className="absolute left-16 right-2 h-0.5 -translate-y-1/2 rounded-full bg-accent"
                style={{
                  boxShadow:
                    "0 0 8px color-mix(in srgb, var(--color-accent) 55%, transparent)",
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
