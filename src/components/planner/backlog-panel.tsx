"use client";

import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CalendarClock,
  CalendarOff,
  CalendarPlus,
  Check,
  GripVertical,
  Inbox,
  Lock,
  Play,
  Star,
  Timer,
} from "lucide-react";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { EnergyBadge, PriorityBadge, TagChip } from "@/components/ui/badges";
import { formatDayLabel } from "@/lib/dates";
import { scheduleTaskAtNextSlot, startFocus } from "@/lib/focus-actions";
import {
  getBlockingTasks,
  isTaskAtRisk,
  isTaskBlocked,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { Task, TimeBlock } from "@/lib/types";
import { PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";
import { PlanTree } from "./plan-tree";

type SidebarTab = "tree" | "backlog" | "due";

interface BacklogPanelProps {
  date: string;
  tasks: Task[];
  backlog: Task[];
  deadlineTasks: Task[];
  blocks: TimeBlock[];
  now: Date;
  topThreeIds: string[];
  className?: string;
  onScheduled?: () => void;
  blockDragging?: boolean;
}

function BacklogCard({
  task,
  allTasks,
  blocks,
  date,
  now,
  pinned,
  onScheduled,
}: {
  task: Task;
  allTasks: Task[];
  blocks: TimeBlock[];
  date: string;
  now: Date;
  pinned: boolean;
  onScheduled?: () => void;
}) {
  const openTask = useUiStore((s) => s.openTask);
  const showToast = useUiStore((s) => s.showToast);
  const toggleTask = useAppStore((s) => s.toggleTask);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: "backlog", taskId: task.id },
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  const blocked = isTaskBlocked(task, allTasks);
  const otherBlock = blocks.find((b) => b.taskId === task.id && b.date !== date);

  const handleToggle = async () => {
    const ok = await toggleTask(task.id);
    if (!ok) {
      const blockers = getBlockingTasks(task, useAppStore.getState().tasks);
      showToast(
        blockers.length > 0
          ? `Blocked by: ${blockers.map((b) => b.title).join(", ")}`
          : "This task is still blocked.",
        "warn",
      );
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target as HTMLElement;
    if (target.closest("button")) return;
    event.preventDefault();
    openTask(task.id);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative rounded-xl border bg-surface p-2 pl-1.5 transition-colors",
        blocked
          ? "border-amber-500/25 hover:border-amber-500/45"
          : "border-line hover:border-line-strong",
        pinned && "border-amber-400/30",
      )}
    >
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag ${task.title} to reorder or schedule`}
          title="Drag to reorder or drop on the timeline"
          className="mt-0.5 grid h-9 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted/70 transition hover:bg-surface-3 hover:text-fg active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label={`Complete ${task.title}`}
          title={blocked ? "Blocked by an open dependency" : "Mark complete"}
          onClick={(e) => {
            e.stopPropagation();
            void handleToggle();
          }}
          className={cn(
            "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border transition",
            task.status === "in_progress"
              ? "border-amber-400/60 bg-amber-400/10"
              : "border-line-strong bg-surface-2 hover:border-accent/70 hover:bg-accent/10",
            blocked && "border-amber-500/30",
          )}
        >
          {task.status === "in_progress" ? (
            <span className="h-2 w-2 rounded-full bg-amber-400" />
          ) : (
            <Check className="h-3.5 w-3.5 text-muted opacity-60 transition group-hover:opacity-100" />
          )}
        </button>

        <div
          role="button"
          tabIndex={0}
          onClick={() => openTask(task.id)}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 flex-1 break-words text-sm font-medium leading-snug">
              {pinned ? (
                <Star
                  aria-label="Non-negotiable"
                  className="mr-1 inline h-3 w-3 shrink-0 fill-amber-300 text-amber-300"
                />
              ) : null}
              {task.title}
            </p>
            <PriorityBadge priority={task.priority} />
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Timer className="h-3 w-3" />
              {formatMinutes(task.estimateMinutes)}
            </span>
            <EnergyBadge energy={task.energy} compact />
            {task.tags.slice(0, 3).map((tag) => (
              <TagChip key={tag} tag={tag} />
            ))}
            {blocked ? (
              <span
                title="This task cannot start until its blocking tasks are complete"
                className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
              >
                <Lock className="h-2.5 w-2.5" />
                Blocked
              </span>
            ) : null}
            {otherBlock ? (
              <span
                title="Scheduled on another day"
                className="inline-flex items-center gap-1 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted"
              >
                <CalendarClock className="h-2.5 w-2.5" />
                {formatDayLabel(otherBlock.date, now)}
              </span>
            ) : null}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-1.5">
            <div className="min-w-0">
              {task.deadline ? (
                <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
              ) : null}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-label={`Schedule ${task.title} at the next free slot`}
                title="Schedule at the next free slot"
                onClick={(e) => {
                  e.stopPropagation();
                  void scheduleTaskAtNextSlot(task.id, date).then((ok) => {
                    if (ok) onScheduled?.();
                  });
                }}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-accent [@media(hover:none)]:h-9 [@media(hover:none)]:w-9"
              >
                <CalendarPlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Start focus on ${task.title}`}
                title="Start focus"
                onClick={(e) => {
                  e.stopPropagation();
                  startFocus(task.id);
                }}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-accent [@media(hover:none)]:h-9 [@media(hover:none)]:w-9"
              >
                <Play className="h-3.5 w-3.5" fill="currentColor" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BacklogPanel({
  date,
  tasks,
  backlog,
  deadlineTasks,
  blocks,
  now,
  topThreeIds,
  className,
  onScheduled,
  blockDragging = false,
}: BacklogPanelProps) {
  const openTask = useUiStore((s) => s.openTask);
  const [tab, setTab] = useState<SidebarTab>("tree");
  const pinnedSet = new Set(topThreeIds);
  const openCount = tasks.filter((t) => t.status !== "done").length;
  const { setNodeRef: setDropRef, isOver: isOverDrop } = useDroppable({
    id: "unschedule-zone",
    data: { type: "unschedule" },
  });

  const tabs: { id: SidebarTab; label: string; count: number }[] = [
    { id: "tree", label: "Tree", count: openCount },
    { id: "backlog", label: "Backlog", count: backlog.length },
    { id: "due", label: "Due", count: deadlineTasks.length },
  ];

  return (
    <aside
      className={cn(
        "relative min-h-0 w-full shrink-0 flex-col border-r border-line bg-surface/30 lg:w-[300px] xl:w-[340px]",
        className ?? "flex",
      )}
    >
      {blockDragging ? (
        <div
          ref={setDropRef}
          className={cn(
            "content-anim absolute inset-x-2 top-2 z-30 flex items-center justify-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-[11px] font-medium shadow-lg shadow-black/40",
            isOverDrop
              ? "border-accent bg-accent/15 text-accent"
              : "border-line-strong bg-surface-2/95 text-muted",
          )}
        >
          <CalendarOff className="h-3.5 w-3.5" />
          Drop here to unschedule the block
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Planner sections"
        className="flex shrink-0 gap-1 border-b border-line px-2 py-2"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition",
              tab === item.id
                ? "bg-surface-3 text-fg"
                : "text-muted hover:bg-surface-2/60 hover:text-fg",
            )}
          >
            {item.label}
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                tab === item.id ? "bg-surface text-muted" : "bg-surface-2 text-muted",
              )}
            >
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {tab === "tree" ? (
        <PlanTree date={date} now={now} onScheduled={onScheduled} />
      ) : tab === "backlog" ? (
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-6">
          <section>
            <div className="px-3 pb-1.5 pt-3">
              <h3 className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <Inbox className="h-3.5 w-3.5 text-accent" />
                Open tasks not planned for this day
              </h3>
            </div>

            <div className="px-3 py-2.5">
              {backlog.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs leading-relaxed text-muted">
                  Nothing in the backlog. Add a task with New task at the top.
                </p>
              ) : (
                <>
                  <p className="mb-2 px-1 text-[11px] leading-snug text-muted/80">
                    Drag a task to the timeline, or tap the calendar icon to schedule
                    it in the next free slot.
                  </p>
                  <SortableContext
                    items={backlog.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <ul className="space-y-1.5">
                      {backlog.map((task) => (
                        <li key={task.id}>
                          <BacklogCard
                            task={task}
                            allTasks={tasks}
                            blocks={blocks}
                            date={date}
                            now={now}
                            pinned={pinnedSet.has(task.id)}
                            onScheduled={onScheduled}
                          />
                        </li>
                      ))}
                    </ul>
                  </SortableContext>
                </>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-6">
          <section>
            <div className="px-3 pb-1.5 pt-3">
              <h3 className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <CalendarClock className="h-3.5 w-3.5 text-accent" />
                Overdue &amp; upcoming
              </h3>
            </div>

            <div className="px-3 py-2.5">
              {deadlineTasks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
                  No deadlines in the next 7 days.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {deadlineTasks.map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => openTask(task.id)}
                        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-line bg-surface px-2.5 py-2 text-left transition hover:border-line-strong hover:bg-surface-2"
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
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
              )}
            </div>
          </section>
        </div>
      )}
    </aside>
  );
}
