"use client";

import { DeadlineBadge } from "@/components/ui/deadline-badge";
import { PriorityBadge } from "@/components/ui/badges";
import { useNow } from "@/hooks/use-now";
import { isTaskAtRisk } from "@/lib/selectors";
import type { QuadrantId, Task } from "@/lib/types";
import { QUADRANT_META, QUADRANT_ORDER, quadrantOfTask } from "@/lib/ui";
import { cn } from "@/lib/utils";

/** 2×2 Urgent/Important matrix over the filtered tasks. */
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

  const groups: Record<QuadrantId, Task[]> = { q1: [], q2: [], q3: [], q4: [] };
  for (const task of tasks) {
    groups[quadrantOfTask(task, now)].push(task);
  }

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      {QUADRANT_ORDER.map((qid) => {
        const meta = QUADRANT_META[qid];
        const items = groups[qid];
        return (
          <section
            key={qid}
            className={cn("flex min-h-[220px] flex-col rounded-2xl border p-4", meta.accent)}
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
              <p className="my-auto text-xs text-muted">No tasks in this quadrant.</p>
            ) : (
              <div className="space-y-1">
                {items.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-start gap-2 rounded-lg px-2 py-2 transition hover:bg-surface-2/70 sm:py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => onToggle(task)}
                      aria-label={`Complete ${task.title}`}
                      title="Mark done"
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border border-line-strong transition hover:border-accent sm:h-4 sm:w-4"
                    />
                    <button
                      type="button"
                      onClick={() => onOpen(task.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-sm">{task.title}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <PriorityBadge priority={task.priority} />
                        <DeadlineBadge
                          deadline={task.deadline}
                          atRisk={isTaskAtRisk(task, now)}
                        />
                        {task.tags.slice(0, 2).map((tag) => (
                          <span key={tag} className="text-[11px] text-muted">
                            #{tag}
                          </span>
                        ))}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
