"use client";

import {
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useDraggable } from "@dnd-kit/core";
import {
  CalendarOff,
  CalendarPlus,
  Check,
  ChevronRight,
  CornerDownRight,
  ExternalLink,
  GripVertical,
  Inbox,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { PlannerMenu, type PlannerMenuItem } from "./planner-menu";
import { formatDayLabel, formatTimeOfDay } from "@/lib/dates";
import { scheduleTaskAtNextSlot, startFocus } from "@/lib/focus-actions";
import { parseNaturalTask } from "@/lib/parser";
import { getBlockingTasks } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { Project, SubTask, Task, TimeBlock } from "@/lib/types";
import { PRIORITY_META } from "@/lib/ui";
import { useUiStore, type ToastTone } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

interface PlanTreeProps {
  date: string;
  now: Date;
  onScheduled?: () => void;
}

interface TreeController {
  date: string;
  now: Date;
  collapsed: Set<string>;
  toggleCollapsed: (key: string) => void;
  editing: { taskId: string; subtaskId?: string } | null;
  editDraft: string;
  setEditDraft: (value: string) => void;
  startEdit: (taskId: string, subtaskId?: string) => void;
  commitEdit: () => void;
  cancelEdit: () => void;
  adding: { taskId: string; parentId: string | null } | null;
  addDraft: string;
  setAddDraft: (value: string) => void;
  startAdd: (taskId: string, parentId: string | null) => void;
  commitAdd: () => Promise<void>;
  cancelAdd: () => void;
  openTask: (id: string) => void;
  showToast: (message: string, tone?: ToastTone) => void;
  blockByTask: Map<string, TimeBlock>;
  onScheduled?: () => void;
}

function indent(depth: number): number {
  return 6 + depth * 14;
}

function isRowControl(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest("button, input, textarea, select, a"))
  );
}

function handleTreeRowKeyDown(
  event: ReactKeyboardEvent<HTMLDivElement>,
  options: {
    nodeKey: string;
    expanded: boolean;
    hasChildren: boolean;
    toggle: (key: string) => void;
    activate: () => void;
    onEdit?: () => void;
  },
) {
  if (event.target !== event.currentTarget) return;
  if (event.key === "ArrowRight" && options.hasChildren) {
    event.preventDefault();
    event.stopPropagation();
    if (!options.expanded) options.toggle(options.nodeKey);
  } else if (event.key === "ArrowLeft" && options.hasChildren) {
    event.preventDefault();
    event.stopPropagation();
    if (options.expanded) options.toggle(options.nodeKey);
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    event.stopPropagation();
    options.activate();
  } else if (event.key === "F2" && options.onEdit) {
    event.preventDefault();
    event.stopPropagation();
    options.onEdit();
  }
}

function TitleInput({
  value,
  onChange,
  onCommit,
  onCancel,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  onCancel: () => void;
  label: string;
}) {
  const doneRef = useRef(false);
  return (
    <input
      autoFocus
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={() => {
        if (doneRef.current) return;
        doneRef.current = true;
        onCommit();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          if (doneRef.current) return;
          doneRef.current = true;
          onCommit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          if (doneRef.current) return;
          doneRef.current = true;
          onCancel();
        }
      }}
      className="mx-1.5 min-w-0 flex-1 rounded-md border border-accent/60 bg-surface-2 px-1.5 py-1 text-xs text-fg outline-none"
    />
  );
}

function AddSubtaskInput({
  depth,
  value,
  onChange,
  onSubmit,
  onCancel,
}: {
  depth: number;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const doneRef = useRef(false);
  const finish = (action: () => void) => {
    if (doneRef.current) return;
    doneRef.current = true;
    action();
  };
  return (
    <div
      className="flex items-center gap-1 py-1 pr-2"
      style={{ paddingLeft: indent(depth) + 20 }}
      onClick={(event) => event.stopPropagation()}
    >
      <CornerDownRight className="h-3 w-3 shrink-0 text-muted/60" />
      <input
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            if (value.trim()) finish(onSubmit);
          } else if (event.key === "Escape") {
            event.preventDefault();
            finish(onCancel);
          }
        }}
        onBlur={() => {
          if (!value.trim()) finish(onCancel);
        }}
        placeholder="Subtask title…"
        aria-label="New subtask title"
        className="min-w-0 flex-1 rounded-md border border-accent/50 bg-surface-2 px-2 py-1 text-xs text-fg outline-none placeholder:text-muted"
      />
      <button
        type="button"
        disabled={!value.trim()}
        onClick={() => {
          if (value.trim()) finish(onSubmit);
        }}
        className="rounded-md bg-accent px-2 py-1 text-[10px] font-semibold text-black transition disabled:opacity-40"
      >
        Add
      </button>
    </div>
  );
}

function SubtaskNode({
  task,
  node,
  allSubtasks,
  depth,
  ctx,
}: {
  task: Task;
  node: SubTask;
  allSubtasks: SubTask[];
  depth: number;
  ctx: TreeController;
}) {
  const toggleSubtask = useAppStore((s) => s.toggleSubtask);
  const children = allSubtasks.filter((s) => s.parentId === node.id);
  const hasChildren = children.length > 0;
  const nodeKey = `sub:${node.id}`;
  const expanded = !ctx.collapsed.has(nodeKey);
  const isEditing = ctx.editing?.taskId === task.id && ctx.editing.subtaskId === node.id;
  const addingHere = ctx.adding?.taskId === task.id && ctx.adding.parentId === node.id;

  const menuItems: PlannerMenuItem[] = [
    {
      label: "Edit title",
      icon: <Pencil className="h-3.5 w-3.5" />,
      onSelect: () => ctx.startEdit(task.id, node.id),
    },
    {
      label: node.done ? "Mark not done" : "Mark done",
      icon: node.done ? (
        <RotateCcw className="h-3.5 w-3.5" />
      ) : (
        <Check className="h-3.5 w-3.5" />
      ),
      onSelect: () => void toggleSubtask(task.id, node.id),
    },
    {
      label: "Add nested subtask",
      icon: <Plus className="h-3.5 w-3.5" />,
      onSelect: () => ctx.startAdd(task.id, node.id),
    },
    {
      label: "Open parent task",
      icon: <ExternalLink className="h-3.5 w-3.5" />,
      onSelect: () => ctx.openTask(task.id),
    },
    {
      label: "Delete subtask",
      icon: <Trash2 className="h-3.5 w-3.5" />,
      danger: true,
      separatorBefore: true,
      onSelect: () => void useAppStore.getState().deleteSubtask(task.id, node.id),
    },
  ];

  return (
    <li role="none">
      <div
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={hasChildren ? expanded : undefined}
        tabIndex={-1}
        style={{ paddingLeft: indent(depth) }}
        onClick={(event) => {
          if (isRowControl(event.target)) return;
          event.currentTarget.focus();
          ctx.openTask(task.id);
        }}
        onDoubleClick={(event) => {
          if (isRowControl(event.target)) return;
          event.preventDefault();
          ctx.startEdit(task.id, node.id);
        }}
        onKeyDown={(event) =>
          handleTreeRowKeyDown(event, {
            nodeKey,
            expanded,
            hasChildren,
            toggle: ctx.toggleCollapsed,
            activate: () => ctx.openTask(task.id),
            onEdit: () => ctx.startEdit(task.id, node.id),
          })
        }
        className="group flex min-h-8 cursor-pointer items-center gap-0.5 rounded-lg pr-0.5 outline-none transition hover:bg-surface-2/60 focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        {hasChildren ? (
          <button
            type="button"
            aria-label={expanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
            onClick={(event) => {
              event.stopPropagation();
              ctx.toggleCollapsed(nodeKey);
            }}
            className="grid h-7 w-5 shrink-0 place-items-center rounded text-muted transition hover:text-fg"
          >
            <ChevronRight
              className={cn("h-3 w-3 transition-transform", expanded && "rotate-90")}
            />
          </button>
        ) : (
          <span className="h-7 w-5 shrink-0" aria-hidden />
        )}
        <button
          type="button"
          aria-label={node.done ? `Mark ${node.title} not done` : `Complete ${node.title}`}
          title={node.done ? "Mark not done" : "Mark done"}
          onClick={(event) => {
            event.stopPropagation();
            void toggleSubtask(task.id, node.id);
          }}
          className={cn(
            "grid h-4 w-4 shrink-0 place-items-center rounded border transition",
            node.done
              ? "border-accent bg-accent text-black"
              : "border-line-strong bg-surface-2 hover:border-accent",
          )}
        >
          {node.done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
        </button>
        {isEditing ? (
          <TitleInput
            value={ctx.editDraft}
            onChange={ctx.setEditDraft}
            onCommit={ctx.commitEdit}
            onCancel={ctx.cancelEdit}
            label={`Edit subtask title ${node.title}`}
          />
        ) : (
          <span
            title={node.title}
            className={cn(
              "ml-1.5 min-w-0 flex-1 truncate text-xs",
              node.done ? "text-muted line-through" : "text-fg/90",
            )}
          >
            {node.title}
          </span>
        )}
        <PlannerMenu
          label={`Options for ${node.title}`}
          items={menuItems}
          buttonClassName="h-7 w-7 shrink-0"
        />
      </div>
      {addingHere ? (
        <AddSubtaskInput
          depth={depth + 1}
          value={ctx.addDraft}
          onChange={ctx.setAddDraft}
          onSubmit={() => void ctx.commitAdd()}
          onCancel={ctx.cancelAdd}
        />
      ) : null}
      {hasChildren && expanded ? (
        <ul role="group" className="space-y-0.5">
          {children.map((child) => (
            <SubtaskNode
              key={child.id}
              task={task}
              node={child}
              allSubtasks={allSubtasks}
              depth={depth + 1}
              ctx={ctx}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function TaskNode({
  task,
  depth,
  ctx,
  block,
}: {
  task: Task;
  depth: number;
  ctx: TreeController;
  block?: TimeBlock;
}) {
  const toggleTask = useAppStore((s) => s.toggleTask);
  const unscheduleTask = useAppStore((s) => s.unscheduleTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({
    id: `tree-task:${task.id}`,
    data: { type: "backlog", taskId: task.id },
  });

  const nodeKey = `task:${task.id}`;
  const hasSubtasks = task.subtasks.length > 0;
  const expanded = !ctx.collapsed.has(nodeKey);
  const isEditing = ctx.editing?.taskId === task.id && !ctx.editing.subtaskId;
  const addingHere = ctx.adding?.taskId === task.id && ctx.adding.parentId === null;
  const blockToday = block && block.date === ctx.date ? block : undefined;
  const otherDay = block && block.date !== ctx.date ? block : undefined;
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;

  const rootSubtasks = task.subtasks.filter(
    (s) => s.parentId === null || !task.subtasks.some((p) => p.id === s.parentId),
  );

  const handleToggle = async () => {
    const ok = await toggleTask(task.id);
    if (!ok) {
      const state = useAppStore.getState();
      const fresh = state.tasks.find((t) => t.id === task.id);
      const blockers = fresh ? getBlockingTasks(fresh, state.tasks) : [];
      ctx.showToast(
        blockers.length > 0
          ? `Blocked by: ${blockers.map((b) => b.title).join(", ")}`
          : "This task is still blocked.",
        "warn",
      );
    }
  };

  const scheduleHere = () => {
    void scheduleTaskAtNextSlot(task.id, ctx.date).then((ok) => {
      if (ok) ctx.onScheduled?.();
    });
  };

  const handleUnschedule = () => {
    void unscheduleTask(task.id).then(() => {
      ctx.showToast(`Moved “${task.title}” back to the backlog.`, "default");
    });
  };

  const menuItems: PlannerMenuItem[] = [
    {
      label: "Edit title",
      icon: <Pencil className="h-3.5 w-3.5" />,
      onSelect: () => ctx.startEdit(task.id),
    },
    {
      label: "Open details",
      icon: <ExternalLink className="h-3.5 w-3.5" />,
      onSelect: () => ctx.openTask(task.id),
    },
    {
      label: "Add subtask",
      icon: <Plus className="h-3.5 w-3.5" />,
      onSelect: () => ctx.startAdd(task.id, null),
    },
    {
      label: "Start focus",
      icon: <Play className="h-3.5 w-3.5" fill="currentColor" />,
      separatorBefore: true,
      onSelect: () => {
        startFocus(task.id, "countdown");
      },
    },
    blockToday
      ? {
          label: "Unschedule",
          icon: <CalendarOff className="h-3.5 w-3.5" />,
          onSelect: handleUnschedule,
        }
      : otherDay
        ? {
            label: "Move to this day",
            icon: <CalendarPlus className="h-3.5 w-3.5" />,
            onSelect: scheduleHere,
          }
        : {
            label: "Schedule at next slot",
            icon: <CalendarPlus className="h-3.5 w-3.5" />,
            onSelect: scheduleHere,
          },
    ...(otherDay
      ? [
          {
            label: "Unschedule",
            icon: <CalendarOff className="h-3.5 w-3.5" />,
            onSelect: handleUnschedule,
          },
        ]
      : []),
    {
      label: "Mark complete",
      icon: <Check className="h-3.5 w-3.5" />,
      separatorBefore: true,
      onSelect: () => void handleToggle(),
    },
    {
      label: "Delete task",
      icon: <Trash2 className="h-3.5 w-3.5" />,
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        void deleteTask(task.id).then(() => {
          ctx.showToast(`Deleted “${task.title}”.`, "default");
        });
      },
    },
  ];

  return (
    <li role="none">
      <div
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={hasSubtasks ? expanded : undefined}
        tabIndex={-1}
        style={{ paddingLeft: indent(depth) }}
        onClick={(event) => {
          if (isRowControl(event.target)) return;
          event.currentTarget.focus();
          ctx.openTask(task.id);
        }}
        onDoubleClick={(event) => {
          if (isRowControl(event.target)) return;
          event.preventDefault();
          ctx.startEdit(task.id);
        }}
        onKeyDown={(event) =>
          handleTreeRowKeyDown(event, {
            nodeKey,
            expanded,
            hasChildren: hasSubtasks,
            toggle: ctx.toggleCollapsed,
            activate: () => ctx.openTask(task.id),
            onEdit: () => ctx.startEdit(task.id),
          })
        }
        className="group flex min-h-9 cursor-pointer items-center gap-0.5 rounded-lg py-0.5 pr-0.5 outline-none transition hover:bg-surface-2/70 focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <button
          type="button"
          ref={setDragRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag ${task.title} to a timeline slot or day`}
          title="Drag to a timeline slot or day"
          onClick={(event) => event.stopPropagation()}
          className={cn(
            "grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center rounded text-muted/40 transition hover:text-fg active:cursor-grabbing",
            isDragging && "opacity-40",
          )}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        {hasSubtasks ? (
          <button
            type="button"
            aria-label={expanded ? `Collapse ${task.title}` : `Expand ${task.title}`}
            onClick={(event) => {
              event.stopPropagation();
              ctx.toggleCollapsed(nodeKey);
            }}
            className="grid h-8 w-5 shrink-0 place-items-center rounded text-muted transition hover:text-fg"
          >
            <ChevronRight
              className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-90")}
            />
          </button>
        ) : (
          <span className="h-8 w-5 shrink-0" aria-hidden />
        )}
        <button
          type="button"
          aria-label={`Complete ${task.title}`}
          title="Mark complete"
          onClick={(event) => {
            event.stopPropagation();
            void handleToggle();
          }}
          className="grid h-5 w-5 shrink-0 place-items-center rounded-md border border-line-strong bg-surface-2 transition hover:border-accent/70 hover:bg-accent/10"
        >
          <Check className="h-3 w-3 text-muted opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100" />
        </button>
        {isEditing ? (
          <TitleInput
            value={ctx.editDraft}
            onChange={ctx.setEditDraft}
            onCommit={ctx.commitEdit}
            onCancel={ctx.cancelEdit}
            label={`Edit title for ${task.title}`}
          />
        ) : (
          <span className="ml-1.5 flex min-w-0 flex-1 items-center gap-1.5">
            <span
              title={`Priority ${task.priority}`}
              className={cn("h-1.5 w-1.5 shrink-0 rounded-full", PRIORITY_META[task.priority].dot)}
            />
            <span
              title={task.title}
              className="line-clamp-2 min-w-0 flex-1 text-xs font-medium leading-snug"
            >
              {task.title}
            </span>
            {hasSubtasks ? (
              <span className="shrink-0 text-[10px] tabular-nums text-muted">
                {doneSubtasks}/{task.subtasks.length}
              </span>
            ) : null}
          </span>
        )}
        {blockToday ? (
          <span
            title={`Scheduled ${formatTimeOfDay(blockToday.startMinutes)}–${formatTimeOfDay(
              blockToday.startMinutes + blockToday.durationMinutes,
            )}`}
            className="inline-flex shrink-0 items-center rounded bg-accent/10 px-1.5 py-0.5 text-[10px] tabular-nums text-accent"
          >
            {formatTimeOfDay(blockToday.startMinutes)}
          </span>
        ) : otherDay ? (
          <span
            title={`Scheduled ${formatDayLabel(otherDay.date, ctx.now)}`}
            className="hidden shrink-0 items-center rounded border border-line px-1.5 py-0.5 text-[10px] text-muted xl:inline-flex"
          >
            {formatDayLabel(otherDay.date, ctx.now)}
          </span>
        ) : null}
        <PlannerMenu
          label={`Options for ${task.title}`}
          items={menuItems}
          buttonClassName="h-8 w-8 shrink-0"
        />
      </div>
      {addingHere ? (
        <AddSubtaskInput
          depth={depth + 1}
          value={ctx.addDraft}
          onChange={ctx.setAddDraft}
          onSubmit={() => void ctx.commitAdd()}
          onCancel={ctx.cancelAdd}
        />
      ) : null}
      {hasSubtasks && expanded ? (
        <ul role="group" className="mt-0.5 space-y-0.5">
          {rootSubtasks.map((node) => (
            <SubtaskNode
              key={node.id}
              task={task}
              node={node}
              allSubtasks={task.subtasks}
              depth={depth + 1}
              ctx={ctx}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Navigable project → task → subtask tree with inline editing and drag to the timeline. */
export function PlanTree({ date, now, onScheduled }: PlanTreeProps) {
  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const projects = useAppStore((s) => s.projects);
  const openTask = useUiStore((s) => s.openTask);
  const showToast = useUiStore((s) => s.showToast);

  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<{ taskId: string; subtaskId?: string } | null>(
    null,
  );
  const [editDraft, setEditDraft] = useState("");
  const [adding, setAdding] = useState<{ taskId: string; parentId: string | null } | null>(
    null,
  );
  const [addDraft, setAddDraft] = useState("");
  const [quick, setQuick] = useState("");
  const treeRef = useRef<HTMLDivElement>(null);

  const toggleCollapsed = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startEdit = (taskId: string, subtaskId?: string) => {
    const task = useAppStore.getState().tasks.find((t) => t.id === taskId);
    if (!task) return;
    const title = subtaskId
      ? (task.subtasks.find((s) => s.id === subtaskId)?.title ?? "")
      : task.title;
    setAddDraft("");
    setAdding(null);
    setEditDraft(title);
    setEditing({ taskId, subtaskId });
  };

  const commitEdit = () => {
    const current = editing;
    const title = editDraft.trim();
    setEditing(null);
    if (!current || !title) return;
    const state = useAppStore.getState();
    const task = state.tasks.find((t) => t.id === current.taskId);
    if (!task) return;
    if (current.subtaskId) {
      if (task.subtasks.some((s) => s.id === current.subtaskId && s.title !== title)) {
        const subtasks = task.subtasks.map((s) =>
          s.id === current.subtaskId ? { ...s, title } : s,
        );
        void state.updateTask(task.id, { subtasks });
      }
    } else if (title !== task.title) {
      void state.updateTask(task.id, { title });
    }
  };

  const cancelEdit = () => setEditing(null);

  const startAdd = (taskId: string, parentId: string | null) => {
    setEditing(null);
    setAddDraft("");
    setAdding({ taskId, parentId });
    const task = useAppStore.getState().tasks.find((t) => t.id === taskId);
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(`task:${taskId}`);
      if (task && parentId) {
        const byId = new Map(task.subtasks.map((s) => [s.id, s]));
        let cursor: string | null | undefined = parentId;
        while (cursor) {
          next.delete(`sub:${cursor}`);
          cursor = byId.get(cursor)?.parentId ?? null;
        }
      }
      return next;
    });
  };

  const commitAdd = async () => {
    const current = adding;
    if (!current) return;
    const title = addDraft.trim();
    setAdding(null);
    setAddDraft("");
    if (!title) return;
    await useAppStore.getState().addSubtask(current.taskId, title, current.parentId);
  };

  const cancelAdd = () => {
    setAdding(null);
    setAddDraft("");
  };

  const openTasks = tasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));

  const sortedProjects = [...projects].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const knownProjectIds = new Set(projects.map((p) => p.id));
  const tasksByProject = new Map<string, Task[]>();
  const inboxTasks: Task[] = [];
  for (const task of openTasks) {
    if (task.projectId && knownProjectIds.has(task.projectId)) {
      const list = tasksByProject.get(task.projectId) ?? [];
      list.push(task);
      tasksByProject.set(task.projectId, list);
    } else {
      inboxTasks.push(task);
    }
  }
  const groups: { key: string; project: Project | null; tasks: Task[] }[] = [
    ...sortedProjects.map((project) => ({
      key: `group:${project.id}`,
      project: project as Project | null,
      tasks: tasksByProject.get(project.id) ?? [],
    })),
    ...(inboxTasks.length > 0
      ? [{ key: "group:inbox", project: null as Project | null, tasks: inboxTasks }]
      : []),
  ];

  const blockByTask = new Map(blocks.map((block) => [block.taskId, block]));

  const ctx: TreeController = {
    date,
    now,
    collapsed,
    toggleCollapsed,
    editing,
    editDraft,
    setEditDraft,
    startEdit,
    commitEdit,
    cancelEdit,
    adding,
    addDraft,
    setAddDraft,
    startAdd,
    commitAdd,
    cancelAdd,
    openTask,
    showToast,
    blockByTask,
    onScheduled,
  };

  const handleQuickAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = quick.trim();
    if (!text) return;
    const parsed = parseNaturalTask(text, new Date());
    const created = await useAppStore.getState().addTask({
      title: parsed.title,
      priority: parsed.priority,
      tags: parsed.tags,
      estimateMinutes: parsed.estimateMinutes ?? 30,
      deadline: parsed.deadline,
      energy: parsed.energy ?? "medium",
    });
    setQuick("");
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete("group:inbox");
      return next;
    });
    showToast(`Added “${created.title}” to the plan.`, "success");
  };

  const addTaskInProject = async (projectId: string) => {
    const created = await useAppStore.getState().addTask({
      title: "New task",
      projectId,
    });
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(`group:${projectId}`);
      return next;
    });
    openTask(created.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        onSubmit={(event) => void handleQuickAdd(event)}
        className="flex shrink-0 items-center gap-1.5 border-b border-line px-3 py-2.5"
      >
        <input
          value={quick}
          onChange={(event) => setQuick(event.target.value)}
          placeholder='Add a task — "Report !p1 45m"'
          aria-label="Quick add task to plan"
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-2/60 px-3 text-xs text-fg outline-none placeholder:text-muted/80 focus:border-accent/50"
        />
        <button
          type="submit"
          disabled={!quick.trim()}
          aria-label="Add task to plan"
          title="Add task to plan"
          className="press btn-primary grid h-10 w-10 shrink-0 place-items-center rounded-xl transition hover:brightness-105 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </form>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 py-2">
        {groups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs leading-relaxed text-muted">
            No open tasks. Type above or use New task to add one.
          </div>
        ) : (
          <div
            ref={treeRef}
            role="tree"
            aria-label="Plan tree"
            tabIndex={0}
            onFocus={(event) => {
              if (event.target !== event.currentTarget) return;
              treeRef.current?.querySelector<HTMLElement>('[role="treeitem"]')?.focus();
            }}
            onKeyDown={(event) => {
              const tree = treeRef.current;
              if (!tree) return;
              const items = Array.from(
                tree.querySelectorAll<HTMLElement>('[role="treeitem"]'),
              );
              if (items.length === 0) return;
              const target = event.target as HTMLElement;
              const index = items.indexOf(target);
              if (event.key === "ArrowDown") {
                event.preventDefault();
                items[index < 0 ? 0 : Math.min(items.length - 1, index + 1)]?.focus();
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                items[index < 0 ? 0 : Math.max(0, index - 1)]?.focus();
              } else if (event.key === "Home") {
                event.preventDefault();
                items[0]?.focus();
              } else if (event.key === "End") {
                event.preventDefault();
                items[items.length - 1]?.focus();
              }
            }}
            className="space-y-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {groups.map((group) => {
              const expanded = !collapsed.has(group.key);
              const project = group.project;
              const menuItems: PlannerMenuItem[] = project
                ? [
                    {
                      label: "New task in project",
                      icon: <Plus className="h-3.5 w-3.5" />,
                      onSelect: () => void addTaskInProject(project.id),
                    },
                    {
                      label: expanded ? "Collapse project" : "Expand project",
                      icon: (
                        <ChevronRight
                          className={cn(
                            "h-3.5 w-3.5 transition-transform",
                            expanded && "rotate-90",
                          )}
                        />
                      ),
                      onSelect: () => toggleCollapsed(group.key),
                    },
                  ]
                : [];
              return (
                <div key={group.key} role="none">
                  <div
                    role="treeitem"
                    aria-level={1}
                    aria-expanded={expanded}
                    tabIndex={-1}
                    onClick={(event) => {
                      if (isRowControl(event.target)) return;
                      event.currentTarget.focus();
                      toggleCollapsed(group.key);
                    }}
                    onKeyDown={(event) =>
                      handleTreeRowKeyDown(event, {
                        nodeKey: group.key,
                        expanded,
                        hasChildren: true,
                        toggle: toggleCollapsed,
                        activate: () => toggleCollapsed(group.key),
                      })
                    }
                    className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 outline-none transition hover:bg-surface-2/70 focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    <ChevronRight
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 text-muted transition-transform",
                        expanded && "rotate-90",
                      )}
                    />
                    {project ? (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: project.color }}
                      />
                    ) : (
                      <Inbox className="h-3.5 w-3.5 shrink-0 text-accent" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                      {project ? project.name : "No project"}
                    </span>
                    <span className="shrink-0 rounded-full bg-surface-3/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted">
                      {group.tasks.length}
                    </span>
                    {project ? (
                      <PlannerMenu
                        label={`Options for ${project.name}`}
                        items={menuItems}
                        buttonClassName="h-7 w-7 shrink-0"
                      />
                    ) : (
                      <span className="h-7 w-7 shrink-0" aria-hidden />
                    )}
                  </div>
                  {expanded ? (
                    group.tasks.length === 0 ? (
                      <p
                        style={{ paddingLeft: indent(1) + 22 }}
                        className="py-1.5 text-[11px] text-muted"
                      >
                        No open tasks.
                      </p>
                    ) : (
                      <ul role="group" className="mt-0.5 space-y-0.5">
                        {group.tasks.map((task) => (
                          <TaskNode
                            key={task.id}
                            task={task}
                            depth={1}
                            ctx={ctx}
                            block={blockByTask.get(task.id)}
                          />
                        ))}
                      </ul>
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
