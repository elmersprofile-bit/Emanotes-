"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Clock3,
  FilePlus2,
  FileText,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { BacklinksPanel } from "@/components/notes/backlinks-panel";
import { formatDateTime, todayKey } from "@/lib/dates";
import { useAppStore } from "@/lib/store";
import type { Note } from "@/lib/types";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function sortByUpdated(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function NotesView() {
  const notes = useAppStore((state) => state.notes);
  const projects = useAppStore((state) => state.projects);
  const selectedNoteId = useUiStore((state) => state.selectedNoteId);
  const setSelectedNote = useUiStore((state) => state.setSelectedNote);

  const [query, setQuery] = useState("");
  const [tagDraft, setTagDraft] = useState("");
  // On phones only one pane shows: the note list, or the open note.
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);
  const noteEditorRequest = useUiStore((state) => state.noteEditorRequest);
  const clearNoteEditorRequest = useUiStore((state) => state.clearNoteEditorRequest);

  useEffect(() => {
    if (!noteEditorRequest) return;
    setMobileEditorOpen(true);
    clearNoteEditorRequest();
  }, [noteEditorRequest, clearNoteEditorRequest]);

  const sortedNotes = useMemo(() => sortByUpdated(notes), [notes]);
  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId],
  );

  // Always keep a valid note selected.
  useEffect(() => {
    if (notes.length === 0) {
      if (selectedNoteId) setSelectedNote(null);
      return;
    }
    if (!selectedNoteId || !notes.some((n) => n.id === selectedNoteId)) {
      setSelectedNote(sortByUpdated(notes)[0].id);
    }
  }, [notes, selectedNoteId, setSelectedNote]);

  // Sync the tags input when the selected note changes.
  const selectedId = selectedNote?.id ?? null;
  const selectedTags = selectedNote?.tags.join(", ") ?? "";
  useEffect(() => {
    setTagDraft(selectedTags);
    // Only re-initialise when switching notes, not on every tag save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedNotes;
    return sortedNotes.filter((note) => {
      if (note.title.toLowerCase().includes(q)) return true;
      if (note.tags.some((tag) => tag.toLowerCase().includes(q))) return true;
      return stripHtml(note.content).toLowerCase().includes(q);
    });
  }, [sortedNotes, query]);

  const wordCount = selectedNote
    ? stripHtml(selectedNote.content).split(/\s+/).filter(Boolean).length
    : 0;
  const journalCount = notes.filter((note) => note.isDaily).length;

  const handleNewNote = async () => {
    const note = await useAppStore.getState().addNote({ title: "Untitled note", content: "" });
    setQuery("");
    useUiStore.getState().setSelectedNote(note.id);
    setMobileEditorOpen(true);
  };

  const handleDeleteNote = async (note: Note) => {
    const label = note.title.trim() || "Untitled note";
    if (!window.confirm(`Delete “${label}”? This cannot be undone.`)) return;
    await useAppStore.getState().deleteNote(note.id);
    const remaining = sortByUpdated(useAppStore.getState().notes);
    const nextId = remaining[0]?.id ?? null;
    useUiStore.getState().setSelectedNote(nextId);
    setMobileEditorOpen(false);
    useUiStore.getState().showToast(`Deleted “${label}”.`, "default");
  };

  const handleRefreshJournal = async (note: Note) => {
    await useAppStore.getState().refreshDailyNote(note.journalDate ?? todayKey());
    useUiStore.getState().showToast("Journal refreshed from today's data.", "success");
  };

  const commitTags = () => {
    if (!selectedNote) return;
    const next = Array.from(
      new Set(
        tagDraft
          .split(",")
          .map((t) => t.trim().replace(/^#/, ""))
          .filter(Boolean),
      ),
    );
    const current = selectedNote.tags;
    const same = next.length === current.length && next.every((t, i) => t === current[i]);
    if (same) {
      setTagDraft(selectedTags);
      return;
    }
    setTagDraft(next.join(", "));
    void useAppStore.getState().updateNote(selectedNote.id, { tags: next });
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Notes list */}
      <aside
        className={cn(
          "min-h-0 w-full shrink-0 flex-col border-r border-line/80 bg-surface/50 backdrop-blur-xl md:flex md:w-64 lg:w-72",
          mobileEditorOpen ? "hidden md:flex" : "flex",
        )}
      >
        <div className="border-b border-line p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/12 text-accent">
                <NotebookPen className="h-3.5 w-3.5" />
              </span>
              Knowledge Vault
            </h2>
            <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-semibold text-muted">
              {notes.length}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {notes.length} note{notes.length === 1 ? "" : "s"} · {journalCount} journal
            {journalCount === 1 ? "" : "s"}
          </p>
          <button
            type="button"
            onClick={() => void handleNewNote()}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-black transition hover:bg-accent-strong"
          >
            <Plus className="h-4 w-4" />
            New note
          </button>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search notes…"
              aria-label="Search notes"
              className="w-full rounded-lg border border-line bg-surface-2 py-2 pl-8 pr-2 text-xs text-fg outline-none placeholder:text-muted transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
            />
          </div>
        </div>

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2">
          {filteredNotes.length === 0 ? (
            <p className="px-3 py-4 text-xs leading-relaxed text-muted">
              {notes.length === 0
                ? "No notes yet. Create your first note."
                : "No notes match your search."}
            </p>
          ) : (
            <ul className="space-y-1">
              {filteredNotes.map((note) => {
                const snippet = stripHtml(note.content).slice(0, 90);
                const selected = note.id === selectedNoteId;
                return (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNote(note.id);
                        setMobileEditorOpen(true);
                      }}
                      className={cn(
                        "w-full rounded-xl border px-3 py-2.5 text-left transition",
                        selected
                          ? "border-accent/35 bg-surface-3 shadow-[0_0_20px_-14px_var(--color-accent)]"
                          : "border-transparent hover:border-line hover:bg-surface-2",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
                          {note.title.trim() || "Untitled note"}
                        </span>
                        {note.isDaily ? (
                          <span className="shrink-0 rounded bg-accent/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-accent">
                            Journal
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {snippet || "Empty note"}
                      </p>
                      <p className="mt-1 text-[10px] text-muted/80">
                        {formatDateTime(note.updatedAt)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Editor */}
      <section
        className={cn(
          "min-h-0 min-w-0 flex-1 flex-col",
          mobileEditorOpen ? "flex" : "hidden md:flex",
        )}
      >
        {selectedNote ? (
          <>
            <header className="border-b border-line px-4 py-3 sm:px-6 sm:py-4">
              <div className="flex items-start gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setMobileEditorOpen(false)}
                  aria-label="Back to notes"
                  className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-muted transition hover:text-fg md:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <input
                  value={selectedNote.title}
                  onChange={(event) =>
                    void useAppStore
                      .getState()
                      .updateNote(selectedNote.id, { title: event.target.value })
                  }
                  placeholder="Note title"
                  aria-label="Note title"
                  className="min-w-0 flex-1 rounded-lg bg-transparent text-xl font-bold tracking-tight text-fg outline-none placeholder:text-muted focus-visible:outline-none sm:text-2xl"
                />
                {selectedNote.isDaily ? (
                  <button
                    type="button"
                    onClick={() => void handleRefreshJournal(selectedNote)}
                    className="mt-0.5 flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 text-xs font-medium text-fg transition hover:border-line-strong hover:bg-surface-3 sm:mt-1"
                    title="Rebuild this journal from today's tasks, focus sessions and scratchpad"
                    aria-label="Refresh journal"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Refresh journal</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleDeleteNote(selectedNote)}
                  title="Delete note"
                  aria-label="Delete note"
                  className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-muted transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 sm:mt-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3 w-3" />
                  Updated {formatDateTime(selectedNote.updatedAt)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  {wordCount} word{wordCount === 1 ? "" : "s"}
                </span>
                {selectedNote.isDaily ? (
                  <span className="rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                    Daily journal
                  </span>
                ) : null}
                <select
                  value={selectedNote.projectId ?? ""}
                  onChange={(event) =>
                    void useAppStore
                      .getState()
                      .updateNote(selectedNote.id, {
                        projectId: event.target.value || null,
                      })
                  }
                  aria-label="Note project"
                  className="rounded-lg border border-line bg-surface-2 px-2 py-1 text-xs text-fg outline-none focus:border-line-strong"
                >
                  <option value="">No project</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
                <input
                  value={tagDraft}
                  onChange={(event) => setTagDraft(event.target.value)}
                  onBlur={commitTags}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitTags();
                      event.currentTarget.blur();
                    }
                  }}
                  placeholder="Tags (comma separated)"
                  aria-label="Note tags"
                  className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-fg outline-none placeholder:text-muted focus:border-line-strong sm:w-52 sm:py-1"
                />
              </div>
            </header>

            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              <RichTextEditor
                key={selectedNote.id}
                value={selectedNote.content}
                onChange={(html) => {
                  void useAppStore.getState().updateNote(selectedNote.id, { content: html });
                }}
                placeholder="Write in markdown… type [[ to link a note, task, or project"
                className="min-h-[50dvh]"
              />
              <BacklinksPanel targetId={selectedNote.id} />
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <FilePlus2 className="h-8 w-8 text-muted/60" />
            <p className="text-sm text-muted">
              No note is open. Create a new note to start capturing ideas.
            </p>
            <button
              type="button"
              onClick={() => void handleNewNote()}
              className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-black transition hover:bg-accent-strong"
            >
              <Plus className="h-4 w-4" />
              New note
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
