"use client";

import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import type { SubTask } from "@/lib/types";
import { cn } from "@/lib/utils";

function AddSubtaskInline({
  taskId,
  parentId,
  label,
  onDone,
}: {
  taskId: string;
  parentId: string | null;
  label: string;
  onDone: () => void;
}) {
  const [title, setTitle] = useState("");

  const submit = async () => {
    const value = title.trim();
    if (!value) return;
    await useAppStore.getState().addSubtask(taskId, value, parentId);
    setTitle("");
    onDone();
  };

  return (
    <div className="mt-1 flex items-center gap-1">
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void submit();
          }
          if (e.key === "Escape") {
            setTitle("");
            onDone();
          }
        }}
        placeholder={label}
        aria-label={label}
        className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs text-fg placeholder:text-muted outline-none focus:border-accent/60"
      />
      <button
        type="button"
        onClick={() => void submit()}
        disabled={!title.trim()}
        className="rounded-lg bg-accent px-2 py-1 text-[11px] font-semibold text-black transition hover:bg-accent-strong disabled:opacity-50"
      >
        Add
      </button>
      <button
        type="button"
        onClick={() => {
          setTitle("");
          onDone();
        }}
        className="rounded-lg border border-line px-2 py-1 text-[11px] text-muted transition hover:text-fg"
      >
        Cancel
      </button>
    </div>
  );
}

function SubtaskNode({
  taskId,
  node,
  subtasks,
  depth,
}: {
  taskId: string;
  node: SubTask;
  subtasks: SubTask[];
  depth: number;
}) {
  const [addingChild, setAddingChild] = useState(false);
  const children = subtasks.filter((s) => s.parentId === node.id);

  return (
    <li>
      <div
        className="group flex items-start gap-1.5 rounded-lg py-1 pr-1 hover:bg-surface-2/60"
        style={{ paddingLeft: 6 + depth * 18 }}
      >
        <button
          type="button"
          onClick={() => void useAppStore.getState().toggleSubtask(taskId, node.id)}
          aria-label={node.done ? "Mark subtask not done" : "Mark subtask done"}
          className={cn(
            "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border transition sm:h-4 sm:w-4",
            node.done
              ? "border-accent bg-accent text-black"
              : "border-line-strong hover:border-accent",
          )}
        >
          {node.done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
        </button>
        <span
          className={cn(
            "min-w-0 flex-1 break-words text-[13px] leading-5",
            node.done && "text-muted line-through",
          )}
        >
          {node.title}
        </span>
        <div className="touch-reveal flex shrink-0 items-center gap-0.5 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
          <button
            type="button"
            aria-label="Add nested subtask"
            title="Add nested subtask"
            onClick={() => setAddingChild((v) => !v)}
            className="grid h-8 w-8 place-items-center rounded text-muted transition hover:bg-surface-3 hover:text-fg sm:h-6 sm:w-6"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Delete subtask"
            title="Delete subtask"
            onClick={() => void useAppStore.getState().deleteSubtask(taskId, node.id)}
            className="grid h-8 w-8 place-items-center rounded text-muted transition hover:bg-red-500/10 hover:text-red-300 sm:h-6 sm:w-6"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {addingChild ? (
        <div style={{ paddingLeft: 26 + depth * 18, paddingRight: 4 }}>
          <AddSubtaskInline
            taskId={taskId}
            parentId={node.id}
            label="Nested subtask…"
            onDone={() => setAddingChild(false)}
          />
        </div>
      ) : null}
      {children.length > 0 ? (
        <ul>
          {children.map((child) => (
            <SubtaskNode
              key={child.id}
              taskId={taskId}
              node={child}
              subtasks={subtasks}
              depth={depth + 1}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Unlimited nested subtasks for the task drawer. */
export function SubtaskTree({ taskId, subtasks }: { taskId: string; subtasks: SubTask[] }) {
  const [rootTitle, setRootTitle] = useState("");

  const known = new Set(subtasks.map((s) => s.id));
  // Orphans (missing parent) are shown at the root so nothing is hidden.
  const roots = subtasks.filter((s) => s.parentId === null || !known.has(s.parentId));
  const doneCount = subtasks.filter((s) => s.done).length;

  const submitRoot = async () => {
    const title = rootTitle.trim();
    if (!title) return;
    await useAppStore.getState().addSubtask(taskId, title, null);
    setRootTitle("");
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>
          {subtasks.length === 0
            ? "No subtasks"
            : `${doneCount}/${subtasks.length} done`}
        </span>
        {subtasks.length > 0 ? (
          <div className="h-1 w-24 overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full bg-accent transition-all"
              style={{ width: `${(doneCount / subtasks.length) * 100}%` }}
            />
          </div>
        ) : null}
      </div>

      {roots.length > 0 ? (
        <ul className="divide-y divide-line">
          {roots.map((node) => (
            <SubtaskNode
              key={node.id}
              taskId={taskId}
              node={node}
              subtasks={subtasks}
              depth={0}
            />
          ))}
        </ul>
      ) : null}

      <div className="flex items-center gap-1.5">
        <input
          value={rootTitle}
          onChange={(e) => setRootTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void submitRoot();
            }
          }}
          placeholder="Add a subtask and press Enter…"
          aria-label="Add a subtask"
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-xs text-fg placeholder:text-muted outline-none focus:border-accent/60 sm:py-1.5"
        />
        <button
          type="button"
          onClick={() => void submitRoot()}
          disabled={!rootTitle.trim()}
          className="inline-flex h-10 items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 text-[11px] text-fg transition hover:border-accent/50 disabled:opacity-50 sm:h-8 sm:py-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>
    </div>
  );
}
