"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  CalendarPlus,
  Check,
  ChevronRight,
  FolderKanban,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Timer,
  X,
} from "lucide-react";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { EnergyBadge, PriorityBadge, TagChip } from "@/components/ui/badges";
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

type StatusFilter = "open" | "done" | "all";
type SortBy = "manual" | "priority" | "deadline" | "estimate";
type ViewMode = "list" | "matrix";

const PRIORITY_RANK: Record<Priority, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };

/** Master Task Engine: quick add (natural language), filters, list and matrix. */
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

  const effectiveProject =
    projectFilter && projects.some((p) => p.id === projectFilter) ? projectFilter : null;

  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );

  const openCount = tasks.filter((t) => t.status !== "done").length;
  const doneCount = tasks.length - openCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter === "open" && task.status === "done") return false;
      if (statusFilter === "done" && task.status !== "done") return false;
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
  }, [tasks, statusFilter, effectiveProject, selectedPriorities, energyFilter, search]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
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
  }, [filtered, sortBy]);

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
    setProjectFilter(null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-3 border-b border-line bg-surface px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Task Engine</h2>
            <p className="text-xs text-muted">
              {openCount} open · {doneCount} completed · {tasks.length} total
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
          <div className="relative flex-1">
            <Plus className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={quickAdd}
              onChange={(e) => setQuickAdd(e.target.value)}
              placeholder='Quick add: "Write report !p1 #work 90m due tomorrow 5pm ~deep"'
              aria-label="Quick add task"
              className={cn(inputClass, "h-9 w-full pl-8 text-sm")}
            />
          </div>
          <button
            type="submit"
            disabled={!quickAdd.trim()}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-black transition hover:bg-accent-strong disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add task
          </button>
        </form>
        <p className="text-[11px] text-muted">
          Syntax: <code className={codeClass}>!p1</code> priority ·{" "}
          <code className={codeClass}>#tag</code> tag · <code className={codeClass}>90m</code>{" "}
          estimate · <code className={codeClass}>due tomorrow 5pm</code> deadline ·{" "}
          <code className={codeClass}>~deep</code> energy
        </p>

        {/* Project chips */}
        <div className="flex flex-wrap items-center gap-1.5">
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
            All projects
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

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              aria-label="Search tasks"
              className={cn(inputClass, "h-8 w-44 pl-8 pr-7")}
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

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className={selectClass}
            aria-label="Status filter"
          >
            <option value="open">Open</option>
            <option value="done">Done</option>
            <option value="all">All statuses</option>
          </select>

          <select
            value={energyFilter}
            onChange={(e) => setEnergyFilter(e.target.value as "all" | EnergyLevel)}
            className={selectClass}
            aria-label="Energy filter"
          >
            <option value="all">All energy</option>
            {ENERGIES.map((energy) => (
              <option key={energy} value={energy}>
                {ENERGY_META[energy].label}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className={selectClass}
            aria-label="Sort tasks"
          >
            <option value="manual">Manual order</option>
            <option value="priority">Priority</option>
            <option value="deadline">Deadline</option>
            <option value="estimate">Estimate</option>
          </select>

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
                    "inline-flex h-8 items-center rounded-lg border px-2 text-[11px] font-semibold transition",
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

          <div className="ml-auto inline-flex items-center rounded-lg border border-line bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition",
                viewMode === "list" ? "bg-surface-3 text-fg" : "text-muted hover:text-fg",
              )}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              aria-pressed={viewMode === "matrix"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition",
                viewMode === "matrix" ? "bg-surface-3 text-fg" : "text-muted hover:text-fg",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Eisenhower
            </button>
          </div>
        </div>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {viewMode === "matrix" ? (
          <EisenhowerMatrix
            tasks={sorted.filter((t) => t.status !== "done")}
            onToggle={(task) => void handleToggle(task)}
            onOpen={openTask}
          />
        ) : sorted.length === 0 ? (
          <TasksEmptyState hasAny={tasks.length > 0} onClear={clearFilters} />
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

function TasksEmptyState({ hasAny, onClear }: { hasAny: boolean; onClear: () => void }) {
  return (
    <div className="grid h-full min-h-[240px] place-items-center rounded-2xl border border-dashed border-line">
      <div className="px-6 text-center">
        <p className="text-sm font-medium">
          {hasAny ? "No tasks match these filters." : "No tasks yet."}
        </p>
        <p className="mt-1 text-xs text-muted">
          {hasAny
            ? "Adjust the filters, or clear them to see all tasks."
            : "Use quick add above to capture your first task — natural language works."}
        </p>
        {hasAny ? (
          <button
            type="button"
            onClick={onClear}
            className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs text-fg transition hover:border-line-strong"
          >
            Clear filters
          </button>
        ) : null}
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
        "group flex items-start gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 transition hover:border-line-strong",
        done && "opacity-75",
      )}
    >
      <button
        type="button"
        onClick={() => onToggle(task)}
        aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        title={blocked ? "Blocked by an open task" : done ? "Reopen task" : "Mark done"}
        className={cn(
          "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition",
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
          <EnergyBadge energy={task.energy} compact />
          {task.recurrence ? (
            <span title={describeRecurrence(task.recurrence)} className="text-muted">
              <Repeat className="h-3.5 w-3.5" />
            </span>
          ) : null}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Timer className="h-3 w-3" />
            {formatMinutes(task.estimateMinutes)}
          </span>
          {task.actualMinutes > 0 ? (
            <span>{formatMinutes(Math.round(task.actualMinutes))} focused</span>
          ) : null}
          {!done ? <span>{formatMinutes(getRemainingMinutes(task))} left</span> : null}
          {totalSubtasks > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3" />
              {doneSubtasks}/{totalSubtasks} subtasks
            </span>
          ) : null}
          {project ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: project.color }}
              />
              {project.name}
            </span>
          ) : null}
          {task.tags.map((tag) => (
            <TagChip key={tag} tag={tag} />
          ))}
          <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
          {blocked ? (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Lock className="h-3 w-3" />
              Blocked by {openBlockers.map((b) => b.title).join(", ")}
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
  "h-8 rounded-lg border border-line bg-surface-2 px-2 text-xs text-fg outline-none transition focus:border-accent/60";
const chipBase =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition";
const codeClass = "rounded bg-surface-3 px-1 py-0.5 text-[10px] text-fg";
const secondaryBtn =
  "inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-fg transition hover:border-line-strong";
const iconBtn =
  "grid h-7 w-7 place-items-center rounded-lg border border-line bg-surface-2 text-muted transition hover:border-line-strong hover:text-fg";
