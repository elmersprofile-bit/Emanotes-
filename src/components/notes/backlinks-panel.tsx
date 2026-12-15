"use client";

import {
  CornerDownRight,
  FileText,
  FolderKanban,
  ListTodo,
  type LucideIcon,
} from "lucide-react";
import { getBacklinks, wikiKindLabel } from "@/lib/links";
import { useAppStore } from "@/lib/store";
import type { WikiKind } from "@/lib/types";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const KIND_ICONS: Record<WikiKind, LucideIcon> = {
  note: FileText,
  task: ListTodo,
  project: FolderKanban,
};

/**
 * Lists every note, task document or project document that links to `targetId`
 * through a [[wiki-link]]. Clicking an item navigates to that source.
 */
export function BacklinksPanel({
  targetId,
  className,
}: {
  targetId: string;
  className?: string;
}) {
  const notes = useAppStore((state) => state.notes);
  const tasks = useAppStore((state) => state.tasks);
  const projects = useAppStore((state) => state.projects);

  const backlinks = getBacklinks(targetId, { notes, tasks, projects });

  return (
    <section className={cn("mt-4 border-t border-line pt-4 text-sm", className)}>
      <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
        <CornerDownRight className="h-3.5 w-3.5" />
        Backlinks
        <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[10px] font-bold text-muted">
          {backlinks.length}
        </span>
      </h3>

      {backlinks.length === 0 ? (
        <p className="text-xs text-muted">
          No items link here yet. Type [[ in any note or task note to link this.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {backlinks.map((item) => {
            const Icon = KIND_ICONS[item.kind];
            return (
              <li key={`${item.kind}:${item.id}`}>
                <button
                  type="button"
                  onClick={() => useUiStore.getState().navigateToWiki(item.kind, item.id)}
                  className="flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-left text-xs text-fg transition hover:border-line-strong hover:bg-surface-3"
                >
                  <Icon className="h-3 w-3 shrink-0 text-muted" />
                  <span className="max-w-[220px] truncate">{item.title}</span>
                  <span className="shrink-0 rounded bg-surface-3 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted">
                    {wikiKindLabel(item.kind)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
