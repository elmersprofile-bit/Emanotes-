"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import {
  ArrowRight,
  CalendarClock,
  Command,
  CornerDownLeft,
  FilePlus2,
  FileText,
  FolderKanban,
  Keyboard,
  ListTodo,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react";
import { PriorityBadge, TagChip } from "@/components/ui/badges";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatDateTime, todayKey } from "@/lib/dates";
import { autoPlanDay } from "@/lib/focus-actions";
import { parseNaturalTask } from "@/lib/parser";
import { useAppStore } from "@/lib/store";
import { VIEWS } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  icon: ReactNode;
  run: () => void | Promise<void>;
  isCreate?: boolean;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

export function CommandPalette() {
  const open = useUiStore((s) => s.commandOpen);
  const setOpen = useUiStore((s) => s.setCommandOpen);
  const setView = useUiStore((s) => s.setView);
  const setSelectedDate = useUiStore((s) => s.setSelectedDate);
  const setMorningOpen = useUiStore((s) => s.setMorningOpen);
  const setEveningOpen = useUiStore((s) => s.setEveningOpen);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const openTask = useUiStore((s) => s.openTask);
  const requestOpenNote = useUiStore((s) => s.requestOpenNote);
  const setProjectFilter = useUiStore((s) => s.setProjectFilter);
  const showToast = useUiStore((s) => s.showToast);
  const addTask = useAppStore((s) => s.addTask);
  const addNote = useAppStore((s) => s.addNote);
  const ensureDailyNote = useAppStore((s) => s.ensureDailyNote);
  const tasks = useAppStore((s) => s.tasks);
  const notes = useAppStore((s) => s.notes);
  const projects = useAppStore((s) => s.projects);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const navCommands = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = VIEWS.map((view) => ({
      id: `view:${view.id}`,
      group: "Go to",
      label: `Go to ${view.label}`,
      hint: `${view.hint} · press ${view.shortcut}`,
      icon: <ArrowRight className="h-3.5 w-3.5" />,
      run: () => setView(view.id),
    }));
    items.push(
      {
        id: "cmd:new-note",
        group: "Create & plan",
        label: "New note",
        hint: "Create a blank note in the vault",
        icon: <FilePlus2 className="h-3.5 w-3.5" />,
        run: async () => {
          const note = await addNote({ title: "Untitled note" });
          requestOpenNote(note.id);
          setView("notes");
        },
      },
      {
        id: "cmd:journal",
        group: "Create & plan",
        label: "Open today's journal",
        hint: "Auto-built from today's tasks, focus and scratchpad",
        icon: <CalendarClock className="h-3.5 w-3.5" />,
        run: async () => {
          const note = await ensureDailyNote();
          requestOpenNote(note.id);
          setView("notes");
        },
      },
      {
        id: "cmd:autoplan",
        group: "Create & plan",
        label: "Auto-plan today",
        hint: "Fill free slots with the highest-priority backlog tasks",
        icon: <Sparkles className="h-3.5 w-3.5" />,
        run: async () => {
          setSelectedDate(todayKey());
          setView("planner");
          await autoPlanDay(todayKey());
        },
      },
      {
        id: "cmd:morning",
        group: "Create & plan",
        label: "Start morning planning",
        hint: "Review yesterday and lock in your top 3",
        icon: <Sun className="h-3.5 w-3.5" />,
        run: () => setMorningOpen(true),
      },
      {
        id: "cmd:evening",
        group: "Create & plan",
        label: "Run evening shutdown",
        hint: "Close the day with a reflection",
        icon: <Moon className="h-3.5 w-3.5" />,
        run: () => setEveningOpen(true),
      },
      {
        id: "cmd:settings",
        group: "App",
        label: "Open settings",
        hint: "Waking hours, accent theme, local backups",
        icon: <Settings className="h-3.5 w-3.5" />,
        run: () => setSettingsOpen(true),
      },
      {
        id: "cmd:shortcuts",
        group: "App",
        label: "Show keyboard shortcuts",
        hint: "Every shortcut on one sheet",
        icon: <Keyboard className="h-3.5 w-3.5" />,
        run: () => setShortcutsOpen(true),
      },
    );
    return items;
  }, [
    addNote,
    ensureDailyNote,
    requestOpenNote,
    setEveningOpen,
    setMorningOpen,
    setSelectedDate,
    setSettingsOpen,
    setShortcutsOpen,
    setView,
  ]);

  const trimmedQuery = query.trim();
  const commandsMode = query.trimStart().startsWith(">");
  const commandFilter = commandsMode
    ? query.trimStart().slice(1).trim().toLowerCase()
    : "";
  const searchQuery = commandsMode ? commandFilter : trimmedQuery.toLowerCase();

  const parsed = useMemo(() => parseNaturalTask(trimmedQuery, new Date()), [trimmedQuery]);
  const showCreate = !commandsMode && trimmedQuery.length > 0;

  const matchesCommand = (command: PaletteItem, q: string) =>
    !q ||
    command.label.toLowerCase().includes(q) ||
    command.hint.toLowerCase().includes(q);

  const visibleItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    if (showCreate) {
      items.push({
        id: "create:task",
        group: "Capture",
        label: parsed.title,
        hint: "Create task",
        icon: <Plus className="h-4 w-4" />,
        isCreate: true,
        run: async () => {
          const draft = parseNaturalTask(trimmedQuery, new Date());
          const created = await addTask({
            title: draft.title,
            priority: draft.priority,
            tags: draft.tags,
            estimateMinutes: draft.estimateMinutes ?? 30,
            deadline: draft.deadline,
            energy: draft.energy ?? "medium",
          });
          showToast(`Task created: ${created.title}`, "success");
        },
      });
    }

    if (commandsMode) {
      for (const command of navCommands) {
        if (matchesCommand(command, commandFilter)) items.push(command);
      }
      return items;
    }

    if (trimmedQuery.length === 0) {
      // Keep the first screen short: just jump between views.
      for (const command of navCommands.slice(0, VIEWS.length)) items.push(command);
      return items;
    }

    // Search existing records while capturing.
    const q = searchQuery;
    const priorityRank: Record<string, number> = { P1: 0, P2: 1, P3: 2, P4: 3 };
    const matchedTasks = tasks
      .filter((task) => {
        const haystack = [task.title, task.tags.join(" "), stripHtml(task.notes)]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort(
        (a, b) =>
          Number(a.status === "done") - Number(b.status === "done") ||
          (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3) ||
          a.order - b.order,
      )
      .slice(0, 6);
    const matchedNotes = notes
      .filter((note) => {
        const haystack = [note.title, note.tags.join(" "), stripHtml(note.content)]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 5);
    const matchedProjects = projects
      .filter((project) =>
        [project.name, project.description].join(" ").toLowerCase().includes(q),
      )
      .slice(0, 4);

    for (const task of matchedTasks) {
      items.push({
        id: `task:${task.id}`,
        group: "Tasks",
        label: task.title.trim() || "Untitled task",
        hint: `${task.priority} · ${formatMinutes(task.estimateMinutes)}${task.status === "done" ? " · done" : ""}`,
        icon: <ListTodo className="h-3.5 w-3.5" />,
        run: () => openTask(task.id),
      });
    }
    for (const note of matchedNotes) {
      items.push({
        id: `note:${note.id}`,
        group: "Notes",
        label: note.title.trim() || "Untitled note",
        hint: note.isDaily ? "Daily journal" : `Note${note.tags.length > 0 ? ` · #${note.tags[0]}` : ""}`,
        icon: <FileText className="h-3.5 w-3.5" />,
        run: () => {
          requestOpenNote(note.id);
          setView("notes");
        },
      });
    }
    for (const project of matchedProjects) {
      items.push({
        id: `project:${project.id}`,
        group: "Projects",
        label: project.name,
        hint: project.description || "Open project tasks",
        icon: <FolderKanban className="h-3.5 w-3.5" />,
        run: () => {
          setView("tasks");
          setProjectFilter(project.id);
        },
      });
    }

    for (const command of navCommands) {
      if (matchesCommand(command, q)) items.push(command);
    }

    return items;
  }, [
    commandsMode,
    commandFilter,
    addTask,
    navCommands,
    notes,
    openTask,
    parsed.title,
    projects,
    requestOpenNote,
    searchQuery,
    setProjectFilter,
    setView,
    showCreate,
    showToast,
    tasks,
    trimmedQuery,
  ]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    setSelectedIndex((current) => {
      const max = Math.max(0, visibleItems.length - 1);
      return Math.min(current, max);
    });
  }, [visibleItems.length]);

  function close() {
    setOpen(false);
    setQuery("");
    setSelectedIndex(0);
  }

  async function runItem(index: number) {
    const item = visibleItems[index];
    if (!item) return;
    await item.run();
    close();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (visibleItems.length > 0) {
        setSelectedIndex((i) => (i + 1) % visibleItems.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (visibleItems.length > 0) {
        setSelectedIndex((i) => (i - 1 + visibleItems.length) % visibleItems.length);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (visibleItems.length > 0) void runItem(selectedIndex);
    }
  }

  const energyLabel =
    parsed.energy === "deep"
      ? "Deep work"
      : parsed.energy === "low"
        ? "Low / admin"
        : parsed.energy === "medium"
          ? "Medium energy"
          : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setOpen(true);
        else close();
      }}
    >
      <DialogContent
        showClose={false}
        className="content-anim fixed left-1/2 top-[max(0.5rem,8dvh)] z-50 w-[calc(100vw-1rem)] -translate-x-1/2 overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl shadow-black/60 sm:top-[12%] sm:w-[min(680px,92vw)]"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>

        <div className="flex items-center gap-2 border-b border-line px-3 py-3 sm:gap-3 sm:px-4">
          <Command className="h-4 w-4 shrink-0 text-accent" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            aria-label="Quick capture, search, or run a command"
            placeholder="Add a task, or search tasks and notes…"
            className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted"
          />
          <kbd className="hidden shrink-0 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted sm:inline">
            esc
          </kbd>
        </div>

        <div className="scroll-thin max-h-[60dvh] overflow-y-auto p-2 sm:max-h-[62vh]">
          {visibleItems.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted">
              No matching tasks, notes or commands for “{trimmedQuery}”. Press Enter
              to create a task instead.
            </p>
          ) : (
            visibleItems.map((item, index) => {
              const active = selectedIndex === index;
              const showGroup = index === 0 || visibleItems[index - 1].group !== item.group;
              return (
                <Fragment key={item.id}>
                  {showGroup ? (
                    <div className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-muted">
                      {item.group}
                    </div>
                  ) : null}
                  {item.isCreate ? (
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => void runItem(index)}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition",
                        active
                          ? "bg-accent/10 ring-1 ring-accent/40"
                          : "hover:bg-surface-2",
                      )}
                    >
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
                        <Plus className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 break-words text-sm font-medium text-fg">
                            {parsed.title}
                          </span>
                          <PriorityBadge priority={parsed.priority} />
                          {parsed.tags.map((tag) => (
                            <TagChip key={tag} tag={tag} />
                          ))}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                          <span>{formatMinutes(parsed.estimateMinutes ?? 30)} estimate</span>
                          <span>
                            {parsed.deadline
                              ? `Due ${formatDateTime(parsed.deadline)}`
                              : "No deadline"}
                          </span>
                          {energyLabel ? <span>{energyLabel}</span> : null}
                        </span>
                      </span>
                      <span className="mt-1 hidden shrink-0 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted sm:inline">
                        ↵ Create task
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => void runItem(index)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition",
                        active
                          ? "bg-accent/10 ring-1 ring-accent/40"
                          : "hover:bg-surface-2",
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                          active
                            ? "bg-accent/15 text-accent"
                            : "bg-surface-3 text-muted",
                        )}
                      >
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-fg">{item.label}</span>
                        <span className="block truncate text-xs text-muted">{item.hint}</span>
                      </span>
                      {active ? (
                        <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted" />
                      ) : null}
                    </button>
                  )}
                </Fragment>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-[11px] text-muted">
          <span>↑↓ navigate · ↵ select · esc close</span>
          <span className="hidden sm:inline">
            Type &gt; for commands · N new task · ? shortcuts
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
