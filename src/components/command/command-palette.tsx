"use client";

import { useEffect, useMemo, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { ArrowRight, Command, CornerDownLeft, FilePlus2, Moon, Plus, Sun } from "lucide-react";
import { PriorityBadge, TagChip } from "@/components/ui/badges";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/dates";
import { parseNaturalTask } from "@/lib/parser";
import { useAppStore } from "@/lib/store";
import { VIEWS } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn, formatMinutes } from "@/lib/utils";

interface NavCommand {
  label: string;
  hint: string;
  icon: ReactNode;
  run: () => void | Promise<void>;
}

export function CommandPalette() {
  const open = useUiStore((s) => s.commandOpen);
  const setOpen = useUiStore((s) => s.setCommandOpen);
  const setView = useUiStore((s) => s.setView);
  const setSelectedNote = useUiStore((s) => s.setSelectedNote);
  const setMorningOpen = useUiStore((s) => s.setMorningOpen);
  const setEveningOpen = useUiStore((s) => s.setEveningOpen);
  const showToast = useUiStore((s) => s.showToast);
  const addTask = useAppStore((s) => s.addTask);
  const addNote = useAppStore((s) => s.addNote);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const navCommands = useMemo<NavCommand[]>(() => {
    const items: NavCommand[] = VIEWS.map((view) => ({
      label: `Go to ${view.label}`,
      hint: `${view.hint} · press ${view.shortcut}`,
      icon: <ArrowRight className="h-3.5 w-3.5" />,
      run: () => setView(view.id),
    }));
    items.push(
      {
        label: "New note",
        hint: "Create a blank note in the vault",
        icon: <FilePlus2 className="h-3.5 w-3.5" />,
        run: async () => {
          const note = await addNote({ title: "Untitled note" });
          setSelectedNote(note.id);
          setView("notes");
        },
      },
      {
        label: "Start morning planning",
        hint: "Review yesterday and lock in your top 3",
        icon: <Sun className="h-3.5 w-3.5" />,
        run: () => setMorningOpen(true),
      },
      {
        label: "Run evening shutdown",
        hint: "Close the day with a reflection",
        icon: <Moon className="h-3.5 w-3.5" />,
        run: () => setEveningOpen(true),
      },
    );
    return items;
  }, [setView, addNote, setSelectedNote, setMorningOpen, setEveningOpen]);

  const trimmedQuery = query.trim();
  const commandsMode = query.trimStart().startsWith(">");
  const commandFilter = commandsMode
    ? query.trimStart().slice(1).trim().toLowerCase()
    : trimmedQuery.toLowerCase();

  const parsed = useMemo(() => parseNaturalTask(trimmedQuery, new Date()), [trimmedQuery]);
  const showCreate = !commandsMode && trimmedQuery.length > 0;

  const filteredCommands = useMemo(
    () =>
      navCommands.filter(
        (command) =>
          commandFilter.length === 0 ||
          command.label.toLowerCase().includes(commandFilter) ||
          command.hint.toLowerCase().includes(commandFilter),
      ),
    [navCommands, commandFilter],
  );

  const offset = showCreate ? 1 : 0;
  const totalItems = offset + filteredCommands.length;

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
      const max = Math.max(0, totalItems - 1);
      return Math.min(current, max);
    });
  }, [totalItems]);

  function close() {
    setOpen(false);
    setQuery("");
    setSelectedIndex(0);
  }

  async function createTask() {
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
    close();
  }

  async function runItem(index: number) {
    if (showCreate && index === 0) {
      await createTask();
      return;
    }
    const command = filteredCommands[index - offset];
    if (!command) return;
    await command.run();
    close();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (totalItems > 0) setSelectedIndex((i) => (i + 1) % totalItems);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (totalItems > 0) setSelectedIndex((i) => (i - 1 + totalItems) % totalItems);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (totalItems > 0) void runItem(selectedIndex);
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
        className="content-anim fixed left-1/2 top-[12%] z-50 w-[min(680px,92vw)] -translate-x-1/2 overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl shadow-black/60"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>

        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Command className="h-4 w-4 shrink-0 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            aria-label="Quick capture or run a command"
            placeholder='Create a task… e.g. "Write report !p1 #work 90m due tomorrow 5pm" — type > for commands'
            className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted"
          />
          <kbd className="hidden shrink-0 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted sm:inline">
            esc
          </kbd>
        </div>

        <div className="scroll-thin max-h-[60vh] overflow-y-auto p-2">
          {showCreate ? (
            <div className="pb-1">
              <div className="px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-muted">
                Capture
              </div>
              <button
                type="button"
                onMouseEnter={() => setSelectedIndex(0)}
                onClick={() => {
                  void runItem(0);
                }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition",
                  selectedIndex === 0 ? "bg-accent/10 ring-1 ring-accent/40" : "hover:bg-surface-2",
                )}
              >
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
                  <Plus className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-fg">{parsed.title}</span>
                    <PriorityBadge priority={parsed.priority} />
                    {parsed.tags.map((tag) => (
                      <TagChip key={tag} tag={tag} />
                    ))}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span>{formatMinutes(parsed.estimateMinutes ?? 30)} estimate</span>
                    <span>
                      {parsed.deadline ? `Due ${formatDateTime(parsed.deadline)}` : "No deadline"}
                    </span>
                    {energyLabel ? <span>{energyLabel}</span> : null}
                  </span>
                </span>
                <span className="mt-1 shrink-0 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">
                  Create task
                </span>
              </button>
            </div>
          ) : null}

          {filteredCommands.length > 0 ? (
            <div>
              <div className="px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-muted">
                {commandsMode ? "Commands" : "Navigate"}
              </div>
              {filteredCommands.map((command, i) => {
                const index = i + offset;
                const active = selectedIndex === index;
                return (
                  <button
                    key={command.label}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => {
                      void runItem(index);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition",
                      active ? "bg-accent/10 ring-1 ring-accent/40" : "hover:bg-surface-2",
                    )}
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-muted">
                      {command.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-fg">{command.label}</span>
                      <span className="block truncate text-xs text-muted">{command.hint}</span>
                    </span>
                    {active ? (
                      <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : !showCreate ? (
            <p className="px-3 py-6 text-center text-sm text-muted">
              No commands match “{query.trimStart().slice(1).trim()}”. Try &gt; again or type a
              task.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-[11px] text-muted">
          <span>↑↓ navigate · ↵ select · esc close</span>
          <span className="hidden sm:inline">N new task · S schedule · Space timer · 1–5 views</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
