"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  CalendarPlus,
  Check,
  ChevronRight,
  Columns3,
  FolderKanban,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
  Timer,
  X,
} from "lucide-react";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { PriorityBadge, TagChip } from "@/components/ui/badges";
import { useNow } from "@/hooks/use-now";
import { formatDateTime, todayKey } from "@/lib/dates";
import { scheduleTaskAtNextSlot, startFocus } from "@/lib/focus-actions";
import { parseNaturalTask } from "@/lib/parser";
import { describeRecurrence } from "@/lib/recurrence";
import { getBlockingTasks, getRemainingMinutes, isTaskAtRisk } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { EnergyLevel, Priority, Project, Task } from "@/lib/types";
import { ENERGIES, ENERGY_META, PRIORITIES, PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";
import { EisenhowerMatrix } from "./eisenhower-matrix";
import { ProjectPanel } from "./project-panel";
import { TaskBoard } from "./task-board";

type StatusFilter = "open" | "done" | "all";
type SortBy = "manual" | "priority" | "deadline" | "estimate";
type ViewMode = "list" | "board" | "matrix";

const PRIORITY_RANK: Record<Priority, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };

function sortTaskList(tasks: Task[], sortBy: SortBy): Task[] {
  const arr = [...tasks];
  if (sortBy === "priority") {
    arr.sort(
      (a, b) =>
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
        a.order - b.order,
    );
  } else if (sortBy === "deadline") {
    arr.sort((a, b) => {
      const ad = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const bd = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      return ad - bd || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    });
  } else if (sortBy === "estimate") {
    arr.sort((a, b) => b.estimateMinutes - a.estimateMinutes);
  } else {
    arr.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
  }
  return arr;
}

/** Tasks: list, Kanban board and Eisenhower matrix. Filters stay hidden until needed. */
export function TasksView() {
  const tasks = useAppStore((s) => s.tasks);
  const projects = useAppStore((s) => s.projects);
  const addTask = useAppStore((s) => s.addTask);
  const toggleTask = useAppStore((s) => s.toggleTask);

  const projectFilter = useUiStore((s) => s.projectFilter);
  const setProjectFilter = useUiStore((s) => s.setProjectFilter);
  const openTask = useUiStore((s) => s.openTask);
  const showToast = useUiStore((s) => s.showToast);
  const now = useNow(30000);

  const [quickAdd, setQuickAdd] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [selectedPriorities, setSelectedPriorities] = useState<Priority[]>([]);
  const [energyFilter, setEnergyFilter] = useState<"all" | EnergyLevel>("all");
  const [sortBy, setSortBy] = useState<SortBy>("manual");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectEditorFocus, setProjectEditorFocus] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const quickInputRef = useRef<HTMLInputElement>(null);

  const effectiveProject =
    projectFilter && projects.some((p) => p.id === projectFilter) ? projectFilter : null;

  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );

  const openCount = tasks.filter((t) => t.status !== "done").length;
  const doneCount = tasks.length - openCount;

  // Everything except the status filter; the board shows all three statuses.
  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (effectiveProject && task.projectId !== effectiveProject) return false;
      if (selectedPriorities.length > 0 && !selectedPriorities.includes(task.priority)) {
        return false;
      }
      if (energyFilter !== "all" && task.energy !== energyFilter) return false;
      if (q) {
        const haystack = [
          task.title,
          task.tags.join(" "),
          task.notes.replace(/<[^>]+>/g, " "),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, effectiveProject, selectedPriorities, energyFilter, search]);

  const filtered = useMemo(
    () =>
      baseFiltered.filter((task) => {
        if (statusFilter === "open") return task.status !== "done";
        if (statusFilter === "done") return task.status === "done";
        return true;
      }),
    [baseFiltered, statusFilter],
  );

  const sorted = useMemo(() => sortTaskList(filtered, sortBy), [filtered, sortBy]);
  const boardTasks = useMemo(
    () => sortTaskList(baseFiltered, sortBy),
    [baseFiltered, sortBy],
  );
  const quickDraft = useMemo(() => parseNaturalTask(quickAdd, now), [quickAdd, now]);

  const activeFilterCount =
    selectedPriorities.length +
    (energyFilter !== "all" ? 1 : 0) +
    (sortBy !== "manual" ? 1 : 0) +
    (viewMode !== "board" && statusFilter !== "open" ? 1 : 0) +
    (effectiveProject ? 1 : 0);

  const handleQuickAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = quickAdd.trim();
    if (!text) return;
    const parsed = parseNaturalTask(text);
    const task = await addTask({
      title: parsed.title,
      priority: parsed.priority,
      tags: parsed.tags,
      estimateMinutes: parsed.estimateMinutes ?? 30,
      deadline: parsed.deadline,
      energy: parsed.energy ?? "medium",
      projectId: effectiveProject,
    });
    setQuickAdd("");
    showToast(
      `Added “${task.title}”${parsed.deadline ? ` · due ${formatDateTime(parsed.deadline)}` : ""}`,
      "success",
    );
  };

  const handleToggle = async (task: Task) => {
    const ok = await toggleTask(task.id);
    if (!ok) {
      const fresh = useAppStore.getState().tasks.find((t) => t.id === task.id) ?? task;
      const blockers = getBlockingTasks(fresh, useAppStore.getState().tasks);
      showToast(
        `Blocked by: ${blockers.map((b) => b.title).join(", ") || "an open task"}`,
        "warn",
      );
    }
  };

  const togglePriority = (priority: Priority) => {
    setSelectedPriorities((prev) =>
      prev.includes(priority) ? prev.filter((p) => p !== priority) : [...prev, priority],
    );
  };

  const clearFilters = () => {
    setSearch("");
    setSelectedPriorities([]);
    setEnergyFilter("all");
    setStatusFilter("open");
    setSortBy("manual");
    setProjectFilter(null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-3 border-b border-line/70 bg-bg/40 px-3 py-3.5 backdrop-blur-xl sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Tasks</h1>
            <p className="mt-0.5 text-xs text-muted">
              {openCount} open · {doneCount} done
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setProjectEditorFocus(null);
              setProjectsOpen(true);
            }}
            className={secondaryBtn}
          >
            <FolderKanban className="h-3.5 w-3.5" />
            Projects
            {projects.length > 0 ? (
              <span className="rounded-full bg-surface-3 px-1.5 text-[10px] tabular-nums text-muted">
                {projects.length}
              </span>
            ) : null}
          </button>
        </div>

        <form onSubmit={(e) => void handleQuickAdd(e)} className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Plus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              ref={quickInputRef}
              value={quickAdd}
              onChange={(e) => setQuickAdd(e.target.value)}
              placeholder='Add a task — try "Draft report !p1 45m due 5pm"'
              aria-label="Quick add task"
              className="h-10 w-full rounded-xl border border-line bg-surface-2/80 pl-9 pr-3 text-sm text-fg outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15 sm:h-11"
            />
          </div>
          <button
            type="submit"
            disabled={!quickAdd.trim()}
            className="press btn-primary inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-black transition hover:brightness-105 disabled:opacity-50 sm:h-11 sm:px-4"
          >
            <Plus className="h-3.5 w-3.5" />
            Add task
          </button>
        </form>
        {quickAdd.trim() ? (
          <div className="fade-in flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <span className="font-medium text-fg">{quickDraft.title}</span>
            <PriorityBadge priority={quickDraft.priority} />
            {quickDraft.tags.map((tag) => (
              <TagChip key={tag} tag={tag} />
            ))}
            <span>{formatMinutes(quickDraft.estimateMinutes ?? 30)}</span>
            {quickDraft.deadline ? (
              <DeadlineBadge deadline={quickDraft.deadline} />
            ) : null}
          </div>
        ) : null}

        {/* Toolbar: search, filters toggle, view switch */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              aria-label="Search tasks"
              className={cn(inputClass, "h-10 w-full pl-8 pr-7 sm:h-9")}
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-fg"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition sm:h-9",
              filtersOpen || activeFilterCount > 0
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-line bg-surface-2/60 text-muted hover:border-line-strong hover:text-fg",
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
            {activeFilterCount > 0 ? (
              <span className="rounded-full bg-accent/20 px-1.5 text-[10px] font-semibold tabular-nums">
                {activeFilterCount}
              </span>
            ) : null}
          </button>

          <div className="ml-auto inline-flex items-center rounded-xl border border-line bg-surface-2/60 p-0.5">
            {(
              [
                ["list", "List", List],
                ["board", "Board", Columns3],
                ["matrix", "Matrix", LayoutGrid],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
                title={mode === "matrix" ? "Eisenhower matrix" : `${label} view`}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs transition sm:h-8",
                  viewMode === mode
                    ? "bg-surface-3 font-medium text-fg"
                    : "text-muted hover:text-fg",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {filtersOpen ? (
          <div className="fade-in space-y-3 rounded-2xl border border-line bg-surface-2/40 p-3">
            {projects.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-muted">Project</span>
                <button
                  type="button"
                  onClick={() => setProjectFilter(null)}
                  className={cn(
                    chipBase,
                    effectiveProject === null
                      ? "border-accent/60 bg-accent/10 text-accent"
                      : "border-line bg-surface-2 text-muted hover:text-fg",
                  )}
                >
                  All
                </button>
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProjectFilter(p.id)}
                    className={cn(
                      chipBase,
                      effectiveProject === p.id
                        ? "border-accent/60 bg-accent/10 text-fg"
                        : "border-line bg-surface-2 text-muted hover:text-fg",
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    {p.name}
                  </button>
                ))}
                {effectiveProject ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProjectEditorFocus(effectiveProject);
                      setProjectsOpen(true);
                    }}
                    className={cn(
                      chipBase,
                      "border-line bg-surface-2 text-accent hover:border-accent/50",
                    )}
                  >
                    <Pencil className="h-3 w-3" />
                    Edit project
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {viewMode !== "board" ? (
                <label className="flex items-center gap-1.5 text-[11px] text-muted">
                  Show
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className={selectClass}
                    aria-label="Status filter"
                  >
                    <option value="open">Open</option>
                    <option value="done">Done</option>
                    <option value="all">All</option>
                  </select>
                </label>
              ) : null}

              <label className="flex items-center gap-1.5 text-[11px] text-muted">
                Energy
                <select
                  value={energyFilter}
                  onChange={(e) => setEnergyFilter(e.target.value as "all" | EnergyLevel)}
                  className={selectClass}
                  aria-label="Energy filter"
                >
                  <option value="all">Any</option>
                  {ENERGIES.map((energy) => (
                    <option key={energy} value={energy}>
                      {ENERGY_META[energy].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[11px] text-muted">
                Sort
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className={selectClass}
                  aria-label="Sort tasks"
                >
                  <option value="manual">Manual</option>
                  <option value="priority">Priority</option>
                  <option value="deadline">Deadline</option>
                  <option value="estimate">Estimate</option>
                </select>
              </label>

              <div className="flex items-center gap-1" role="group" aria-label="Filter by priority">
                {PRIORITIES.map((priority) => {
                  const active = selectedPriorities.includes(priority);
                  return (
                    <button
                      key={priority}
                      type="button"
                      aria-pressed={active}
                      title={PRIORITY_META[priority].label}
                      onClick={() => togglePriority(priority)}
                      className={cn(
                        "inline-flex h-9 items-center rounded-lg border px-2.5 text-[11px] font-semibold transition",
                        active
                          ? PRIORITY_META[priority].badge
                          : "border-line bg-surface-2 text-muted hover:text-fg",
                      )}
                    >
                      {PRIORITY_META[priority].short}
                    </button>
                  );
                })}
              </div>

              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ml-auto text-xs font-medium text-accent underline-offset-2 hover:underline"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
            {projects.length === 0 ? (
              <p className="text-[11px] text-muted">
                Group related tasks with Projects — open the Projects button above.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6 sm:py-4">
        {viewMode === "matrix" ? (
          <EisenhowerMatrix
            tasks={sorted.filter((t) => t.status !== "done")}
            onToggle={(task) => void handleToggle(task)}
            onOpen={openTask}
          />
        ) : viewMode === "board" ? (
          <TaskBoard tasks={boardTasks} onOpen={openTask} />
        ) : sorted.length === 0 ? (
          <TasksEmptyState
            hasAny={tasks.length > 0}
            onClear={clearFilters}
            onAdd={() => quickInputRef.current?.focus()}
          />
        ) : (
          <div className="space-y-2">
            {sorted.map((task) => (
              <TaskListRow
                key={task.id}
                task={task}
                now={now}
                project={task.projectId ? (projectById.get(task.projectId) ?? null) : null}
                allTasks={tasks}
                onToggle={(t) => void handleToggle(t)}
                onOpen={openTask}
                onFocus={(id) => {
                  startFocus(id, "countdown");
                }}
                onSchedule={(id) => {
                  void scheduleTaskAtNextSlot(id, todayKey());
                }}
              />
            ))}
          </div>
        )}
      </div>

      <ProjectPanel
        open={projectsOpen}
        onOpenChange={setProjectsOpen}
        focusProjectId={projectEditorFocus}
      />
    </div>
  );
}

function TasksEmptyState({
  hasAny,
  onClear,
  onAdd,
}: {
  hasAny: boolean;
  onClear: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="grid h-full min-h-[260px] place-items-center rounded-2xl border border-dashed border-line bg-surface/30">
      <div className="max-w-sm px-6 text-center">
        <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-line bg-surface-2 text-accent">
          <List className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-semibold text-fg">
          {hasAny ? "No tasks match these filters." : "No tasks yet."}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {hasAny
            ? "Adjust or clear the filters to see all your tasks."
            : "Write a task the way you would say it. Emanotes picks up priority, tags and times."}
        </p>
        {hasAny ? (
          <button
            type="button"
            onClick={onClear}
            className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-fg transition hover:border-line-strong"
          >
            Clear filters
          </button>
        ) : (
          <button
            type="button"
            onClick={onAdd}
            className="press btn-primary mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-black transition hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" />
            Add your first task
          </button>
        )}
      </div>
    </div>
  );
}

function TaskListRow({
  task,
  now,
  project,
  allTasks,
  onToggle,
  onOpen,
  onFocus,
  onSchedule,
}: {
  task: Task;
  now: Date;
  project: Project | null;
  allTasks: Task[];
  onToggle: (task: Task) => void;
  onOpen: (id: string) => void;
  onFocus: (id: string) => void;
  onSchedule: (id: string) => void;
}) {
  const done = task.status === "done";
  const openBlockers = done ? [] : getBlockingTasks(task, allTasks);
  const blocked = openBlockers.length > 0;
  const totalSubtasks = task.subtasks.length;
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;
  const variance = task.varianceMinutes;

  return (
    <div
      className={cn(
        "card-hover group relative flex items-start gap-2 overflow-hidden rounded-xl border border-line bg-surface py-3 pl-3.5 pr-2.5 transition hover:border-line-strong hover:bg-surface-2/40 sm:gap-3 sm:py-2.5 sm:pl-4 sm:pr-3",
        done && "opacity-75",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-[3px]",
          PRIORITY_META[task.priority].bar,
          done && "opacity-30",
        )}
      />
      <button
        type="button"
        onClick={() => onToggle(task)}
        aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        title={blocked ? "Blocked by an open task" : done ? "Reopen task" : "Mark done"}
        className={cn(
          "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border transition sm:h-5 sm:w-5",
          done
            ? "border-accent bg-accent text-black"
            : blocked
              ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
              : "border-line-strong hover:border-accent",
        )}
      >
        {done ? (
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        ) : blocked ? (
          <Lock className="h-3 w-3" />
        ) : null}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpen(task.id)}
            className={cn(
              "text-left text-sm font-medium text-fg transition hover:text-accent",
              done && "text-muted line-through hover:text-muted",
            )}
          >
            {task.title.trim() || "Untitled task"}
          </button>
          <PriorityBadge priority={task.priority} />
          {task.recurrence ? (
            <span title={describeRecurrence(task.recurrence)} className="text-muted">
              <Repeat className="h-3.5 w-3.5" />
            </span>
          ) : null}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Timer className="h-3 w-3" />
            {formatMinutes(task.estimateMinutes)}
          </span>
          {task.actualMinutes > 0 ? (
            <span>{formatMinutes(Math.round(task.actualMinutes))} focused</span>
          ) : null}
          {!done && task.actualMinutes > 0 ? (
            <span>{formatMinutes(getRemainingMinutes(task))} left</span>
          ) : null}
          {totalSubtasks > 0 ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Check className="h-3 w-3" />
              {doneSubtasks}/{totalSubtasks}
            </span>
          ) : null}
          {project ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: project.color }}
              />
              {project.name}
            </span>
          ) : null}
          {task.tags.slice(0, 2).map((tag) => (
            <TagChip key={tag} tag={tag} />
          ))}
          {task.tags.length > 2 ? (
            <span title={task.tags.slice(2).map((t) => `#${t}`).join(" ")}>
              +{task.tags.length - 2}
            </span>
          ) : null}
          <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
          {blocked ? (
            <span
              title={`Blocked by ${openBlockers.map((b) => b.title).join(", ")}`}
              className="inline-flex items-center gap-1 text-amber-300"
            >
              <Lock className="h-3 w-3" />
              Blocked
            </span>
          ) : null}
        </div>

        {done && variance !== null ? (
          <div className="mt-1 text-[11px] text-muted">
            Estimated: {formatMinutes(task.estimateMinutes)} | Actual:{" "}
            {formatMinutes(Math.round(task.actualMinutes))}
            <span
              className={cn(
                "ml-1.5",
                variance > 0 ? "text-amber-300" : variance < 0 ? "text-emerald-300" : "",
              )}
            >
              ({variance > 0 ? "+" : ""}
              {variance}m variance)
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {!done ? (
          <>
            <button
              type="button"
              onClick={() => onFocus(task.id)}
              title="Start focus (countdown)"
              aria-label={`Start focus on ${task.title}`}
              className={iconBtn}
            >
              <Play className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSchedule(task.id)}
              title="Schedule in the next free slot today"
              aria-label={`Schedule ${task.title} today`}
              className={iconBtn}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
            </button>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          title="Open task"
          aria-label={`Open ${task.title}`}
          className={iconBtn}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

const inputClass =
  "rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-fg placeholder:text-muted outline-none transition focus:border-accent/60";
const selectClass =
  "h-9 rounded-lg border border-line bg-surface-2 px-2 text-xs text-fg outline-none transition focus:border-accent/60";
const chipBase =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition";
const secondaryBtn =
  "inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2/60 px-3 text-xs font-medium text-fg transition hover:border-line-strong sm:h-9";
const iconBtn =
  "grid h-9 w-9 place-items-center rounded-lg border border-line bg-surface-2 text-muted transition hover:border-line-strong hover:text-fg lg:h-8 lg:w-8";
