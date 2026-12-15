"use client";

import { useState, type ReactNode } from "react";
import {
  CalendarClock,
  Check,
  ChevronDown,
  Coffee,
  Hourglass,
  RotateCcw,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { BacklinksPanel } from "@/components/notes/backlinks-panel";
import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useNow } from "@/hooks/use-now";
import {
  formatDateTime,
  formatDayLabel,
  formatTimeOfDay,
  isoToLocalInput,
  localInputToIso,
  todayKey,
} from "@/lib/dates";
import { scheduleTaskAtNextSlot, startFocus } from "@/lib/focus-actions";
import { describeRecurrence } from "@/lib/recurrence";
import {
  getBlockForTask,
  getBlockingTasks,
  getDependents,
  getRemainingMinutes,
  getTransitiveBlockers,
  isTaskAtRisk,
  isTaskBlocked,
} from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { EnergyLevel, Priority, RecurrenceRule, Task } from "@/lib/types";
import {
  DAY_NAMES_SHORT,
  ENERGIES,
  ENERGY_META,
  PRIORITIES,
  PRIORITY_META,
} from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";
import { SubtaskTree } from "./subtask-tree";

/** Slide-over task editor driven by the UI store (selectedTaskId + taskDrawerOpen). */
export function TaskDrawer() {
  const open = useUiStore((s) => s.taskDrawerOpen);
  const selectedTaskId = useUiStore((s) => s.selectedTaskId);
  const closeTask = useUiStore((s) => s.closeTask);
  const task = useAppStore((s) =>
    selectedTaskId ? (s.tasks.find((t) => t.id === selectedTaskId) ?? null) : null,
  );

  if (!open || !task) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) closeTask();
      }}
    >
      <DialogContent className="drawer-anim fixed right-0 top-0 z-50 flex h-dvh w-full max-w-[600px] flex-col border-l border-line bg-surface shadow-2xl">
        <DialogTitle className="sr-only">Task details</DialogTitle>
        <TaskDrawerBody key={task.id} task={task} />
      </DialogContent>
    </Dialog>
  );
}

function TaskDrawerBody({ task }: { task: Task }) {
  const tasks = useAppStore((s) => s.tasks);
  const projects = useAppStore((s) => s.projects);
  const blocks = useAppStore((s) => s.blocks);
  const updateTask = useAppStore((s) => s.updateTask);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const unscheduleTask = useAppStore((s) => s.unscheduleTask);

  const closeTask = useUiStore((s) => s.closeTask);
  const openTask = useUiStore((s) => s.openTask);
  const showToast = useUiStore((s) => s.showToast);

  const now = useNow(30000);
  const [tagInput, setTagInput] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(
    task.blockedBy.length > 0 || task.recurrence !== null,
  );

  const done = task.status === "done";
  const blocked = !done && isTaskBlocked(task, tasks);
  const openBlockers = getBlockingTasks(task, tasks);
  const dependents = getDependents(task.id, tasks);
  const block = getBlockForTask(blocks, task.id);
  const rule = task.recurrence;

  // Candidate blockers: exclude self, existing blockers, redundant transitive
  // blockers, and any task that would create a dependency cycle.
  const transitive = getTransitiveBlockers(task.id, tasks);
  const blockerOptions = tasks.filter((t) => {
    if (t.id === task.id || t.status === "done") return false;
    if (task.blockedBy.includes(t.id)) return false;
    if (transitive.has(t.id)) return false;
    return !getTransitiveBlockers(t.id, tasks).has(task.id);
  });

  const handleToggle = async () => {
    const ok = await toggleTask(task.id);
    if (!ok) {
      const state = useAppStore.getState();
      const fresh = state.tasks.find((t) => t.id === task.id);
      const freshBlockers = fresh ? getBlockingTasks(fresh, state.tasks) : [];
      showToast(
        `Blocked by: ${freshBlockers.map((b) => b.title).join(", ") || "an open task"}`,
        "warn",
      );
    }
  };

  const handleDelete = async () => {
    const label = task.title.trim() || "Untitled task";
    if (!window.confirm(`Delete “${label}”? This cannot be undone.`)) return;
    await deleteTask(task.id);
    closeTask();
    showToast("Task deleted");
  };

  const addTag = async () => {
    const cleaned = tagInput
      .trim()
      .replace(/^#+/, "")
      .replace(/,+$/, "")
      .trim()
      .toLowerCase();
    if (!cleaned) {
      setTagInput("");
      return;
    }
    if (!task.tags.includes(cleaned)) {
      await updateTask(task.id, { tags: [...task.tags, cleaned] });
    }
    setTagInput("");
  };

  const removeTag = async (tag: string) => {
    await updateTask(task.id, { tags: task.tags.filter((t) => t !== tag) });
  };

  const addBlocker = async (blockerId: string) => {
    if (!blockerId || task.blockedBy.includes(blockerId)) return;
    await updateTask(task.id, { blockedBy: [...task.blockedBy, blockerId] });
  };

  const removeBlocker = async (blockerId: string) => {
    await updateTask(task.id, {
      blockedBy: task.blockedBy.filter((id) => id !== blockerId),
    });
  };

  const setRule = async (next: RecurrenceRule | null) => {
    await updateTask(task.id, { recurrence: next });
  };

  const handleKindChange = async (value: string) => {
    if (value === "none") {
      await setRule(null);
      return;
    }
    const base: RecurrenceRule = rule ?? {
      kind: "daily",
      timeOfDay: null,
      weekdays: [1, 2, 3, 4, 5],
      intervalDays: 3,
    };
    await setRule({ ...base, kind: value as RecurrenceRule["kind"] });
  };

  const toggleWeekday = async (day: number) => {
    if (!rule) return;
    const weekdays = rule.weekdays.includes(day)
      ? rule.weekdays.filter((d) => d !== day)
      : [...rule.weekdays, day].sort((a, b) => a - b);
    await setRule({ ...rule, weekdays });
  };

  return (
    <>
      {/* Header */}
      <header
        className="shrink-0 space-y-3 border-b border-line p-4 pr-12 sm:p-5 sm:pr-14"
        style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
      >
        <input
          value={task.title}
          onChange={(e) => void updateTask(task.id, { title: e.target.value })}
          placeholder="Untitled task"
          aria-label="Task title"
          className="w-full rounded-lg bg-transparent text-base font-semibold text-fg outline-none placeholder:text-muted focus-visible:outline-none sm:text-lg"
        />
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[11px] font-medium",
              done
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : task.status === "in_progress"
                  ? "border-sky-500/40 bg-sky-500/10 text-sky-300"
                  : "border-line bg-surface-2 text-muted",
            )}
          >
            {done ? "Done" : task.status === "in_progress" ? "In progress" : "To do"}
          </span>
          <DeadlineBadge deadline={task.deadline} atRisk={isTaskAtRisk(task, now)} />
          {block ? (
            <button
              type="button"
              onClick={() => void unscheduleTask(task.id)}
              title="Remove this task from the timeline"
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted transition hover:border-line-strong hover:text-fg"
            >
              <CalendarClock className="h-3 w-3 text-accent" />
              {formatTimeOfDay(block.startMinutes)} · Unschedule
            </button>
          ) : null}
          {done && task.varianceMinutes !== null ? (
            <span>
              Estimated: {formatMinutes(task.estimateMinutes)} | Actual:{" "}
              {formatMinutes(Math.round(task.actualMinutes))}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-muted">Focus</span>
          <button
            type="button"
            onClick={() => startFocus(task.id, "countdown")}
            disabled={done}
            className={focusBtn}
          >
            <Timer className="h-3.5 w-3.5" />
            Countdown
          </button>
          <button
            type="button"
            onClick={() => startFocus(task.id, "pomodoro")}
            disabled={done}
            className={focusBtn}
          >
            <Coffee className="h-3.5 w-3.5" />
            Pomodoro
          </button>
          <button
            type="button"
            onClick={() => startFocus(task.id, "stopwatch")}
            disabled={done}
            className={focusBtn}
          >
            <Hourglass className="h-3.5 w-3.5" />
            Flowtime
          </button>
        </div>
      </header>

      {/* Scrollable body */}
      <div className="scroll-thin min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-5">
        <Section title="Basics">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Priority">
              <select
                value={task.priority}
                onChange={(e) =>
                  void updateTask(task.id, { priority: e.target.value as Priority })
                }
                className={inputClass}
                aria-label="Priority"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_META[p].label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Energy required">
              <select
                value={task.energy}
                onChange={(e) =>
                  void updateTask(task.id, { energy: e.target.value as EnergyLevel })
                }
                className={inputClass}
                aria-label="Energy required"
              >
                {ENERGIES.map((energy) => (
                  <option key={energy} value={energy}>
                    {ENERGY_META[energy].label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Estimated duration (minutes)">
              <input
                type="number"
                min={1}
                step={5}
                value={task.estimateMinutes}
                onChange={(e) => {
                  const value = parseInt(e.target.value, 10);
                  if (!Number.isNaN(value)) {
                    void updateTask(task.id, { estimateMinutes: value });
                  }
                }}
                className={inputClass}
                aria-label="Estimated duration in minutes"
              />
              <p className="mt-1 text-[11px] text-muted">
                Actual: {formatMinutes(Math.round(task.actualMinutes))} · Remaining:{" "}
                {formatMinutes(getRemainingMinutes(task))}
              </p>
            </Field>

            <Field label="Hard deadline">
              <div className="flex items-center gap-1.5">
                <input
                  type="datetime-local"
                  value={isoToLocalInput(task.deadline)}
                  onChange={(e) =>
                    void updateTask(task.id, {
                      deadline: localInputToIso(e.target.value),
                    })
                  }
                  className={inputClass}
                  aria-label="Hard deadline"
                />
                {task.deadline ? (
                  <button
                    type="button"
                    onClick={() => void updateTask(task.id, { deadline: null })}
                    className={iconBtn}
                    aria-label="Clear deadline"
                    title="Clear deadline"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </Field>

            <Field label="Project">
              <select
                value={task.projectId ?? ""}
                onChange={(e) =>
                  void updateTask(task.id, { projectId: e.target.value || null })
                }
                className={inputClass}
                aria-label="Project"
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Tags">
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface-2 px-2 py-1.5 transition focus-within:border-accent/60">
                {task.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-[11px] text-fg"
                  >
                    #{tag}
                    <button
                      type="button"
                      aria-label={`Remove tag ${tag}`}
                      onClick={() => void removeTag(tag)}
                      className="text-muted transition hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      void addTag();
                    }
                  }}
                  onBlur={() => {
                    if (tagInput.trim()) void addTag();
                  }}
                  placeholder={task.tags.length > 0 ? "Add tag…" : "Add a tag"}
                  aria-label="Add tag"
                  className="min-w-[80px] flex-1 bg-transparent text-xs text-fg outline-none placeholder:text-muted"
                />
              </div>
            </Field>
          </div>
        </Section>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setAdvancedOpen((open) => !open)}
            aria-expanded={advancedOpen}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-xs font-medium text-muted transition hover:border-line-strong hover:text-fg"
          >
            <span className="flex min-w-0 items-center gap-2">
              <ChevronDown
                className={cn("h-4 w-4 shrink-0 transition", advancedOpen && "rotate-180")}
              />
              <span className="truncate text-fg">More options</span>
              {!advancedOpen && (task.blockedBy.length > 0 || task.recurrence) ? (
                <span className="truncate rounded-full bg-surface-3 px-2 py-0.5 text-[10px] text-fg">
                  {task.blockedBy.length > 0 && task.recurrence
                    ? "Dependencies · Repeats"
                    : task.blockedBy.length > 0
                      ? "Dependencies"
                      : "Repeats"}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 text-[11px] text-muted">
              {advancedOpen ? "Hide" : "Blocking, repeat"}
            </span>
          </button>

          {advancedOpen ? (
            <div className="space-y-6">
        <Section title="Dependencies" hint={blocked ? "Blocked by open work" : undefined}>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {task.blockedBy.length === 0 ? (
                <span className="text-xs text-muted">
                  No blockers. This task can start now.
                </span>
              ) : null}
              {task.blockedBy.map((id) => {
                const blocker = tasks.find((t) => t.id === id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-fg"
                  >
                    {blocker?.status === "done" ? (
                      <Check className="h-3 w-3 text-accent" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    )}
                    {blocker ? blocker.title : "Missing task"}
                    <button
                      type="button"
                      aria-label={`Remove blocker ${blocker?.title ?? "Missing task"}`}
                      onClick={() => void removeBlocker(id)}
                      className="text-muted transition hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>

            <select
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id) void addBlocker(id);
              }}
              className={inputClass}
              aria-label="Add blocking task"
            >
              <option value="">Add a blocker…</option>
              {blockerOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            {openBlockers.length > 0 ? (
              <p className="text-xs text-amber-300">
                Blocked by: {openBlockers.map((b) => b.title).join(", ")}. This task
                cannot start or complete until they are done.
              </p>
            ) : task.blockedBy.length > 0 ? (
              <p className="text-xs text-emerald-300">
                All blockers are complete — this task is unblocked.
              </p>
            ) : null}

            {dependents.length > 0 ? (
              <div className="pt-1">
                <p className="mb-1 text-[11px] text-muted">Blocks these tasks:</p>
                <div className="flex flex-wrap gap-1.5">
                  {dependents.map((dep) => (
                    <button
                      key={dep.id}
                      type="button"
                      onClick={() => openTask(dep.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-fg transition hover:border-accent/50"
                    >
                      {dep.status === "done" ? (
                        <Check className="h-3 w-3 text-accent" />
                      ) : null}
                      {dep.title}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </Section>

        <Section title="Schedule">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5">
            {block ? (
              <div className="text-xs">
                <p className="font-medium text-fg">
                  {formatDayLabel(block.date)} · {formatTimeOfDay(block.startMinutes)} –{" "}
                  {formatTimeOfDay(block.startMinutes + block.durationMinutes)}
                </p>
                <p className="mt-0.5 text-muted">
                  {formatMinutes(block.durationMinutes)} time block
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted">Not scheduled on the timeline.</p>
            )}
            <div className="flex items-center gap-1.5">
              {block ? (
                <button
                  type="button"
                  onClick={() => void unscheduleTask(task.id)}
                  className={secondaryBtn}
                >
                  Unschedule
                </button>
              ) : null}
              {!done ? (
                <button
                  type="button"
                  onClick={() => void scheduleTaskAtNextSlot(task.id, todayKey())}
                  className={secondaryBtn}
                >
                  Schedule today
                </button>
              ) : null}
            </div>
          </div>
        </Section>

        <Section title="Recurrence">
          <div className="space-y-2 rounded-xl border border-line bg-surface-2/60 p-3">
            <select
              value={rule?.kind ?? "none"}
              onChange={(e) => void handleKindChange(e.target.value)}
              className={inputClass}
              aria-label="Recurrence"
            >
              <option value="none">Does not repeat</option>
              <option value="daily">Every day</option>
              <option value="weekdays">Specific weekdays</option>
              <option value="everyNDays">Every N days after completion</option>
            </select>

            {rule ? (
              <>
                {rule.kind === "weekdays" ? (
                  <div className="flex flex-wrap gap-1">
                    {DAY_NAMES_SHORT.map((label, day) => {
                      const active = rule.weekdays.includes(day);
                      return (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => void toggleWeekday(day)}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[11px] font-medium transition",
                            active
                              ? "border-accent/60 bg-accent/15 text-accent"
                              : "border-line bg-surface text-muted hover:text-fg",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {rule.kind === "everyNDays" ? (
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span>Repeat after</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={rule.intervalDays}
                      onChange={(e) => {
                        const value = parseInt(e.target.value, 10);
                        if (!Number.isNaN(value)) {
                          void setRule({ ...rule, intervalDays: Math.max(1, value) });
                        }
                      }}
                      className={cn(inputClass, "w-20")}
                      aria-label="Days after completion"
                    />
                    <span>day(s)</span>
                  </div>
                ) : null}

                <div className="flex items-center gap-2 text-xs text-muted">
                  <label htmlFor="recurrence-time">Deadline time</label>
                  <input
                    id="recurrence-time"
                    type="time"
                    value={rule.timeOfDay ?? ""}
                    onChange={(e) =>
                      void setRule({ ...rule, timeOfDay: e.target.value || null })
                    }
                    className={cn(inputClass, "w-32")}
                  />
                  {rule.timeOfDay ? (
                    <button
                      type="button"
                      onClick={() => void setRule({ ...rule, timeOfDay: null })}
                      className="text-[11px] underline-offset-2 transition hover:text-fg hover:underline"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>

                <p className="text-[11px] text-muted">
                  {describeRecurrence(rule)} · the next instance is created when you
                  complete this task.
                </p>
              </>
            ) : (
              <p className="text-[11px] text-muted">
                Turn on recurrence for routine tasks such as “Every weekday at
                06:00” or “Every 3 days after completion”.
              </p>
            )}
          </div>
        </Section>
            </div>
          ) : null}
        </div>

        <Section
          title="Subtasks"
          hint={
            task.subtasks.length > 0
              ? `${task.subtasks.filter((s) => s.done).length}/${task.subtasks.length} done`
              : undefined
          }
        >
          <SubtaskTree taskId={task.id} subtasks={task.subtasks} />
        </Section>

        <Section title="Notes">
          <div className="rounded-xl border border-line bg-surface-2/50 p-3">
            <RichTextEditor
              key={task.id}
              value={task.notes}
              onChange={(html) => void updateTask(task.id, { notes: html })}
              placeholder="Detailed notes, links, and checklists… type [[ to link a note, task, or project."
              compact
            />
          </div>
          <BacklinksPanel targetId={task.id} />
        </Section>
      </div>

      {/* Footer */}
      <footer
        className="flex shrink-0 items-center justify-between gap-3 border-t border-line p-3 sm:p-4"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div             className="hidden min-w-0 text-[11px] leading-4 text-muted lg:block">
          <p>Created {formatDateTime(task.createdAt)}</p>
          <p>Updated {formatDateTime(task.updatedAt)}</p>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-none">
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
          <button
            type="button"
            onClick={() => void handleToggle()}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition",
              done
                ? "border border-line bg-surface-2 text-fg hover:border-line-strong"
                : blocked
                  ? "border border-amber-500/40 bg-amber-500/10 text-amber-300"
                  : "bg-accent text-black hover:bg-accent-strong",
            )}
          >
            {done ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            {done ? "Reopen task" : "Complete task"}
          </button>
        </div>
      </footer>
    </>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold text-muted">{title}</h3>
        {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-medium text-muted">{label}</p>
      {children}
    </div>
  );
}

const inputClass =
  "w-full rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-sm text-fg placeholder:text-muted outline-none transition focus:border-accent/60";
const iconBtn =
  "grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-muted transition hover:border-line-strong hover:text-fg";
const secondaryBtn =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[11px] font-medium text-fg transition hover:border-accent/50";
const focusBtn =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition hover:border-accent/50 hover:text-accent disabled:opacity-40 sm:h-8 sm:px-2.5";
