"use client";

import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { PriorityBadge } from "@/components/ui/badges";
import { useNow } from "@/hooks/use-now";
import { formatDateTime } from "@/lib/dates";
import { getQuadrantMovePatch } from "@/lib/quadrants";
import { isTaskAtRisk } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { QuadrantId, Task } from "@/lib/types";
import { PRIORITY_META, QUADRANT_META, QUADRANT_ORDER, quadrantOfTask } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

function MatrixTaskRow({
  task,
  now,
  onToggle,
  onOpen,
}: {
  task: Task;
  now: Date;
  onToggle: (task: Task) => void;
  onOpen: (taskId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `matrix:${task.id}`,
    data: { type: "matrix-task", taskId: task.id },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex items-start gap-1 rounded-lg py-2 pr-1 transition hover:bg-surface-2/60",
        isDragging && "opacity-30",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag ${task.title} to another quadrant`}
        title="Drag to another quadrant (priority follows the quadrant)"
        className="mt-0.5 grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted/60 transition hover:bg-surface-3 hover:text-fg active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onToggle(task)}
        aria-label={`Complete ${task.title}`}
        title="Mark done"
        className="mt-1 h-6 w-6 shrink-0 rounded-md border border-line-strong transition hover:border-accent"
      />
      <button
        type="button"
        onClick={() => onOpen(task.id)}
        className="min-w-0 flex-1 text-left"
      >
        <span className="block truncate text-sm">{task.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={task.priority} />
          <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
          {task.tags.slice(0, 2).map((tag) => (
            <span key={tag} className="text-[11px] text-muted">
              #{tag}
            </span>
          ))}
        </span>
      </button>
    </div>
  );
}

function QuadrantPanel({
  qid,
  items,
  now,
  onToggle,
  onOpen,
}: {
  qid: QuadrantId;
  items: Task[];
  now: Date;
  onToggle: (task: Task) => void;
  onOpen: (taskId: string) => void;
}) {
  const meta = QUADRANT_META[qid];
  const { setNodeRef, isOver } = useDroppable({
    id: qid,
    data: { type: "quadrant" },
  });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex min-h-[220px] flex-col rounded-2xl border p-4 transition-colors",
        meta.accent,
        isOver && "ring-2 ring-accent/50",
      )}
    >
      <header className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={cn("mt-0.5 h-2.5 w-2.5 rounded-full", meta.bar)} />
          <div>
            <h3 className="text-sm font-semibold">{meta.title}</h3>
            <p className="text-[11px] text-muted">{meta.subtitle}</p>
          </div>
        </div>
        <span className="rounded-full border border-line bg-surface/60 px-2 py-0.5 text-[11px] tabular-nums text-muted">
          {items.length}
        </span>
      </header>

      {items.length === 0 ? (
        <p className="my-auto text-xs text-muted">
          {isOver ? "Drop here" : "No tasks in this quadrant."}
        </p>
      ) : (
        <div className="space-y-1">
          {items.map((task) => (
            <MatrixTaskRow
              key={task.id}
              task={task}
              now={now}
              onToggle={onToggle}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * 2×2 Urgent/Important matrix over the filtered tasks.
 * Drag a task by its grip handle onto another quadrant to reprioritize it.
 */
export function EisenhowerMatrix({
  tasks,
  onToggle,
  onOpen,
}: {
  tasks: Task[];
  onToggle: (task: Task) => void;
  onOpen: (taskId: string) => void;
}) {
  const now = useNow(60000);
  const updateTask = useAppStore((s) => s.updateTask);
  const showToast = useUiStore((s) => s.showToast);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const groups: Record<QuadrantId, Task[]> = { q1: [], q2: [], q3: [], q4: [] };
  for (const task of tasks) {
    groups[quadrantOfTask(task, now)].push(task);
  }

  const activeTask = activeTaskId
    ? (tasks.find((task) => task.id === activeTaskId) ?? null)
    : null;

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as { taskId?: string } | undefined;
    setActiveTaskId(data?.taskId ?? String(event.active.id).replace(/^matrix:/, ""));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveTaskId(null);
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    if (overId !== "q1" && overId !== "q2" && overId !== "q3" && overId !== "q4") return;
    const target: QuadrantId = overId;

    const activeData = active.data.current as { taskId?: string } | undefined;
    const taskId = activeData?.taskId ?? String(active.id).replace(/^matrix:/, "");
    const state = useAppStore.getState();
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || task.status === "done") return;

    const nowDate = new Date();
    if (quadrantOfTask(task, nowDate) === target) return;

    const moved = getQuadrantMovePatch(task, target, nowDate);
    await updateTask(task.id, moved.patch);

    const parts = [`priority ${moved.patch.priority}`];
    if (moved.deadlineMoved && moved.deadline) {
      parts.push(`deadline moved to ${formatDateTime(moved.deadline)}`);
    }
    showToast(
      `Moved “${task.title}” to ${QUADRANT_META[target].title} — ${parts.join(", ")}.`,
      "success",
    );
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={(event) => void handleDragEnd(event)}
      onDragCancel={() => setActiveTaskId(null)}
    >
      <p className="mb-3 text-xs text-muted">
        Drag a task by its grip to another quadrant. Priority follows the quadrant;
        a deadline changes only when the urgency must change.
      </p>
      <div className="grid grid-cols-1 gap-3 min-[1100px]:grid-cols-2">
        {QUADRANT_ORDER.map((qid) => (
          <QuadrantPanel
            key={qid}
            qid={qid}
            items={groups[qid]}
            now={now}
            onToggle={onToggle}
            onOpen={onOpen}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <div className="flex w-[260px] items-center gap-2 rounded-xl border border-accent/60 bg-surface-2 px-3 py-2.5 shadow-2xl shadow-black/70">
            <span
              className={cn(
                "h-4 w-1 shrink-0 rounded-full",
                PRIORITY_META[activeTask.priority].bar,
              )}
            />
            <span className="truncate text-sm font-medium">{activeTask.title}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
