"use client";

import { useEffect, useState } from "react";
import { FolderKanban, Plus, Trash2 } from "lucide-react";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAppStore } from "@/lib/store";
import type { Project } from "@/lib/types";
import { PROJECT_COLORS } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

/**
 * Projects dialog: manage projects, their color/description and each project's
 * attached rich-text document (with [[wiki-link]] support).
 */
export function ProjectPanel({
  open,
  onOpenChange,
  focusProjectId = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focusProjectId?: string | null;
}) {
  const projects = useAppStore((s) => s.projects);
  const addProject = useAppStore((s) => s.addProject);
  const updateProject = useAppStore((s) => s.updateProject);
  const deleteProject = useAppStore((s) => s.deleteProject);
  const setProjectFilter = useUiStore((s) => s.setProjectFilter);
  const showToast = useUiStore((s) => s.showToast);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<string>(PROJECT_COLORS[0]);

  useEffect(() => {
    if (!open) return;
    const current = useAppStore.getState().projects;
    if (focusProjectId && current.some((p) => p.id === focusProjectId)) {
      setSelectedId(focusProjectId);
      return;
    }
    setSelectedId((prev) =>
      prev && current.some((p) => p.id === prev) ? prev : (current[0]?.id ?? null),
    );
  }, [open, focusProjectId]);

  const selected = projects.find((p) => p.id === selectedId) ?? null;

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) return;
    const project = await addProject({ name, color: newColor });
    setNewName("");
    setSelectedId(project.id);
    setNewColor(PROJECT_COLORS[(projects.length + 1) % PROJECT_COLORS.length]);
    showToast(`Project “${project.name}” created`, "success");
  };

  const handleDelete = async (project: Project) => {
    if (
      !window.confirm(
        `Delete project “${project.name}”? Tasks and notes stay, but they lose this project.`,
      )
    ) {
      return;
    }
    await deleteProject(project.id);
    const remaining = useAppStore.getState().projects;
    setSelectedId(remaining[0]?.id ?? null);
    if (useUiStore.getState().projectFilter === project.id) {
      setProjectFilter(null);
    }
    showToast(`Project “${project.name}” deleted`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="content-anim fixed left-1/2 top-1/2 z-50 flex max-h-[92dvh] w-[min(820px,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl sm:max-h-[86dvh] sm:w-[min(820px,94vw)]">
        <div className="shrink-0 border-b border-line px-4 pb-4 pt-4 pr-12 sm:px-5 sm:pt-5">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <FolderKanban className="h-4 w-4 text-accent" />
            Projects
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs text-muted">
            Group tasks and notes. Each project has an attached document, and any
            note or task can link to it with [[Project name]].
          </DialogDescription>
        </div>

        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* Project list + add form */}
          <div className="flex w-full shrink-0 flex-col border-b border-line sm:w-52 sm:border-b-0 sm:border-r">
            <div className="scroll-thin max-h-36 min-h-0 flex-1 space-y-1 overflow-y-auto p-2 sm:max-h-none">
              {projects.length === 0 ? (
                <p className="p-2 text-xs text-muted">No projects yet.</p>
              ) : (
                projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition",
                      p.id === selectedId
                        ? "bg-surface-2 text-fg"
                        : "text-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate">{p.name}</span>
                  </button>
                ))
              )}
            </div>

            <div className="shrink-0 space-y-2 border-t border-line p-3">
              <div className="flex items-center gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAdd();
                    }
                  }}
                  placeholder="New project name"
                  aria-label="New project name"
                  className={cn(inputClass, "min-w-0 flex-1")}
                />
                <button
                  type="button"
                  onClick={() => void handleAdd()}
                  disabled={!newName.trim()}
                  aria-label="Add project"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-black transition hover:bg-accent-strong disabled:opacity-50 sm:hidden"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:gap-1">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`New project color ${c}`}
                    onClick={() => setNewColor(c)}
                    className={cn(
                      "h-6 w-6 rounded-full transition sm:h-4 sm:w-4",
                      newColor === c &&
                        "ring-2 ring-fg ring-offset-2 ring-offset-surface",
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => void handleAdd()}
                disabled={!newName.trim()}
                className="hidden w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-accent-strong disabled:opacity-50 sm:flex"
              >
                <Plus className="h-3.5 w-3.5" />
                Add project
              </button>
            </div>
          </div>

          {/* Selected project editor */}
          <div className="scroll-thin min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {selected ? (
              <div key={selected.id} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <input
                    value={selected.name}
                    onChange={(e) =>
                      void updateProject(selected.id, { name: e.target.value })
                    }
                    placeholder="Project name"
                    aria-label="Project name"
                    className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-lg font-semibold outline-none transition focus:border-line focus:bg-surface-2"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDelete(selected)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300 transition hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] text-muted">Color</span>
                  {PROJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Set project color ${c}`}
                      onClick={() =>
                        void updateProject(selected.id, { color: c })
                      }
                      className={cn(
                        "h-6 w-6 rounded-full transition sm:h-5 sm:w-5",
                        selected.color === c &&
                          "ring-2 ring-fg ring-offset-2 ring-offset-surface",
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="project-description"
                    className="text-[11px] uppercase tracking-wider text-muted"
                  >
                    Description
                  </label>
                  <input
                    id="project-description"
                    value={selected.description}
                    onChange={(e) =>
                      void updateProject(selected.id, {
                        description: e.target.value,
                      })
                    }
                    placeholder="What is this project about?"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-muted">
                    Project document
                  </p>
                  <div className="rounded-xl border border-line bg-surface-2/60 p-3">
                    <RichTextEditor
                      key={selected.id}
                      value={selected.doc}
                      onChange={(html) =>
                        void updateProject(selected.id, { doc: html })
                      }
                      placeholder="Plan, notes, links… type [[ to link notes, tasks, or projects."
                      compact
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid h-full min-h-[220px] place-items-center text-center text-sm text-muted">
                <div>
                  <FolderKanban className="mx-auto mb-2 h-6 w-6 opacity-50" />
                  <p>No project selected.</p>
                  <p className="mt-1 text-xs">
                    Create one on the left to attach a document.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const inputClass =
  "w-full rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-sm text-fg placeholder:text-muted outline-none transition focus:border-accent/60 sm:py-1.5";
