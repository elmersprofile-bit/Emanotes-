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
import {
  CheckCircle2,
  CircleDashed,
  Clock3,
  GripVertical,
  ListChecks,
  Repeat,
} from "lucide-react";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { EnergyBadge, PriorityBadge } from "@/components/ui/badges";
import { useNow } from "@/hooks/use-now";
import { describeRecurrence } from "@/lib/recurrence";
import { getBlockingTasks, isTaskAtRisk } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { Project, Task, TaskStatus } from "@/lib/types";
import { PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

interface ColumnMeta {
  id: TaskStatus;
  title: string;
  hint: string;
  icon: typeof CircleDashed;
  accent: string;
  tint: string;
}

const COLUMNS: ColumnMeta[] = [
  {
    id: "todo",
    title: "To do",
    hint: "Captured, not started",
    icon: CircleDashed,
    accent: "text-sky-300",
    tint: "bg-sky-500/10 border-sky-500/30",
  },
  {
    id: "in_progress",
    title: "In progress",
    hint: "Being worked on now",
    icon: Clock3,
    accent: "text-amber-300",
    tint: "bg-amber-500/10 border-amber-500/30",
  },
  {
    id: "done",
    title: "Done",
    hint: "Completed tasks",
    icon: CheckCircle2,
    accent: "text-emerald-300",
    tint: "bg-emerald-500/10 border-emerald-500/30",
  },
];

function BoardCardBody({
  task,
  project,
  allTasks,
  now,
  compact = false,
}: {
  task: Task;
  project: Project | null;
  allTasks: Task[];
  now: Date;
  compact?: boolean;
}) {
  const done = task.status === "done";
  const blockers = done ? [] : getBlockingTasks(task, allTasks);
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;

  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-start gap-2">
        <span
          className={cn(
            "mt-0.5 h-4 w-1 shrink-0 rounded-full",
            PRIORITY_META[task.priority].bar,
          )}
        />
        <p
          className={cn(
            "min-w-0 flex-1 break-words text-[13px] font-medium leading-snug",
            done && "text-muted line-through",
          )}
        >
          {task.title.trim() || "Untitled task"}
        </p>
        <PriorityBadge priority={task.priority} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Clock3 className="h-3 w-3" />
          {formatMinutes(task.estimateMinutes)}
        </span>
        <EnergyBadge energy={task.energy} compact />
        {task.recurrence ? (
          <span title={describeRecurrence(task.recurrence)}>
            <Repeat className="h-3 w-3" />
          </span>
        ) : null}
        {task.subtasks.length > 0 ? (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <ListChecks className="h-3 w-3" />
            {doneSubtasks}/{task.subtasks.length}
          </span>
        ) : null}
        {project ? (
          <span className="inline-flex max-w-[110px] items-center gap-1 truncate rounded-full border border-line bg-surface-2 px-1.5 py-0.5">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: project.color }}
            />
            <span className="truncate">{project.name}</span>
          </span>
        ) : null}
        {blockers.length > 0 ? (
          <span className="text-amber-300">Blocked</span>
        ) : null}
      </div>

      {!compact && (task.deadline || task.tags.length > 0) ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <DeadlineBadge
            deadline={task.deadline}
            atRisk={isTaskAtRisk(task, now)}
          />
          {task.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[10px] text-muted"
            >
              #{tag}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function BoardCard({
  task,
  project,
  allTasks,
  now,
  onOpen,
}: {
  task: Task;
  project: Project | null;
  allTasks: Task[];
  now: Date;
  onOpen: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { taskId: task.id },
  });

  return (
    <div
      ref={setNodeRef}
      style={
        transform
          ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
          : undefined
      }
      className={cn(
        "group flex items-start gap-1 rounded-xl border border-line bg-surface p-2 pl-1 transition hover:border-line-strong",
        isDragging && "z-20 opacity-30 shadow-2xl",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag ${task.title} to another column`}
        title="Drag to move between columns"
        className="mt-0.5 grid h-8 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted/60 transition hover:bg-surface-3 hover:text-fg active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onOpen(task.id)}
        className="flex min-w-0 flex-1 rounded-lg px-1 py-0.5 text-left outline-none"
      >
        <BoardCardBody task={task} project={project} allTasks={allTasks} now={now} />
      </button>
    </div>
  );
}

function BoardColumn({
  column,
  tasks,
  projects,
  allTasks,
  now,
  onOpen,
}: {
  column: ColumnMeta;
  tasks: Task[];
  projects: Map<string, Project>;
  allTasks: Task[];
  now: Date;
  onOpen: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: "column", status: column.id },
  });
  const Icon = column.icon;

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex min-h-[420px] snap-start flex-col rounded-2xl border transition-colors",
        isOver
          ? "border-accent/60 bg-accent/[0.04]"
          : "border-line bg-surface/40",
      )}
    >
      <header className="flex items-center justify-between gap-2 border-b border-line/70 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-lg border",
              column.tint,
              column.accent,
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{column.title}</h3>
            <p className="truncate text-[10px] text-muted">{column.hint}</p>
          </div>
        </div>
        <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted">
          {tasks.length}
        </span>
      </header>

      <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2">
        {tasks.length === 0 ? (
          <div
            className={cn(
              "grid flex-1 place-items-center rounded-xl border border-dashed px-3 py-8 text-center text-[11px]",
              isOver
                ? "border-accent/60 bg-accent/5 text-accent"
                : "border-line text-muted",
            )}
          >
            {isOver ? "Drop here" : "No tasks here yet."}
          </div>
        ) : (
          tasks.map((task) => (
            <BoardCard
              key={task.id}
              task={task}
              project={task.projectId ? (projects.get(task.projectId) ?? null) : null}
              allTasks={allTasks}
              now={now}
              onOpen={onOpen}
            />
          ))
        )}
      </div>
    </section>
  );
}

/**
 * Kanban board: drag a task between To do, In progress and Done.
 * Column drags use the task title only; completing a task goes through the
 * dependency guard in `toggleTask`.
 */
export function TaskBoard({
  tasks,
  onOpen,
}: {
  tasks: Task[];
  onOpen: (id: string) => void;
}) {
  const allTasks = useAppStore((s) => s.tasks);
  const projects = useAppStore((s) => s.projects);
  const showToast = useUiStore((s) => s.showToast);
  const now = useNow(30000);
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const grouped: Record<TaskStatus, Task[]> = {
    todo: [],
    in_progress: [],
    done: [],
  };
  for (const task of tasks) grouped[task.status].push(task);

  const activeTask = activeId ? (allTasks.find((t) => t.id === activeId) ?? null) : null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;
    const taskId = String(active.id);
    const target = over.id as TaskStatus;
    if (target !== "todo" && target !== "in_progress" && target !== "done") return;

    const state = useAppStore.getState();
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || task.status === target) return;

    if (target === "done") {
      const ok = await state.toggleTask(taskId);
      if (!ok) {
        const blockers = getBlockingTasks(task, state.tasks);
        showToast(
          `Blocked by: ${blockers.map((b) => b.title).join(", ") || "an open task"}`,
          "warn",
        );
      }
      return;
    }

    if (task.status === "done") {
      const reopened = await state.toggleTask(taskId);
      if (!reopened) return;
    }
    const fresh = useAppStore.getState().tasks.find((t) => t.id === taskId);
    if (!fresh) return;
    const nextStatus: TaskStatus = target;
    if (fresh.status !== nextStatus) {
      await useAppStore.getState().updateTask(taskId, { status: nextStatus });
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={(event) => void handleDragEnd(event)}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="grid snap-x snap-mandatory grid-flow-col auto-cols-[86%] gap-3 overflow-x-auto pb-2 sm:auto-cols-[70%] md:grid-flow-row md:auto-cols-auto md:grid-cols-3 md:overflow-visible md:pb-0">
        {COLUMNS.map((column) => (
          <BoardColumn
            key={column.id}
            column={column}
            tasks={grouped[column.id]}
            projects={projectMap}
            allTasks={allTasks}
            now={now}
            onOpen={onOpen}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <div className="flex w-[280px] items-start gap-1 rounded-xl border border-accent/60 bg-surface-2 p-2 shadow-2xl shadow-black/70">
            <BoardCardBody
              task={activeTask}
              project={
                activeTask.projectId
                  ? (projectMap.get(activeTask.projectId) ?? null)
                  : null
              }
              allTasks={allTasks}
              now={now}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
