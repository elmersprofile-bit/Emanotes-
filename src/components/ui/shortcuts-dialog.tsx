"use client";

import { Command, Keyboard, MousePointerClick, Navigation } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

interface ShortcutGroup {
  title: string;
  icon: typeof Keyboard;
  items: { keys: string[]; label: string }[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: "Global",
    icon: Command,
    items: [
      { keys: ["⌘", "K"], label: "Open command palette and quick capture" },
      { keys: ["N"], label: "Capture a new task" },
      { keys: ["?"], label: "Show this shortcuts sheet" },
      { keys: ["Esc"], label: "Close the active dialog" },
    ],
  },
  {
    title: "Navigate",
    icon: Navigation,
    items: [
      { keys: ["1"], label: "Today dashboard" },
      { keys: ["2"], label: "Planner" },
      { keys: ["3"], label: "Task engine" },
      { keys: ["4"], label: "Notes vault" },
      { keys: ["5"], label: "Habits" },
      { keys: ["6"], label: "Analytics" },
      { keys: ["T"], label: "Jump to today in the planner" },
    ],
  },
  {
    title: "Focus & schedule",
    icon: MousePointerClick,
    items: [
      { keys: ["Space"], label: "Pause, resume, or start focus on the next task" },
      { keys: ["S"], label: "Schedule the selected task in the next free slot" },
    ],
  },
];

/** Keyboard shortcuts reference, opened with `?` or from the sidebar. */
export function ShortcutsDialog() {
  const open = useUiStore((s) => s.shortcutsOpen);
  const setOpen = useUiStore((s) => s.setShortcutsOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="content-anim fixed left-1/2 top-1/2 z-50 max-h-[88dvh] w-[min(620px,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto scroll-thin rounded-2xl border border-line-strong bg-surface p-5 shadow-2xl shadow-black/60 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/15 text-accent">
            <Keyboard className="h-4.5 w-4.5" />
          </span>
          <div>
            <DialogTitle className="text-lg font-bold">Keyboard shortcuts</DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-muted">
              Move faster without leaving the keyboard.
            </DialogDescription>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {GROUPS.map((group) => {
            const Icon = group.icon;
            return (
              <section
                key={group.title}
                className={cn(
                  "rounded-xl border border-line bg-surface-2/60 p-3.5",
                  group.title === "Navigate" && "sm:row-span-2",
                )}
              >
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  <Icon className="h-3.5 w-3.5" />
                  {group.title}
                </h3>
                <ul className="mt-2.5 space-y-2">
                  {group.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-start justify-between gap-3 text-xs"
                    >
                      <span className="min-w-0 text-fg/90">{item.label}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        {item.keys.map((key) => (
                          <kbd
                            key={key}
                            className="min-w-6 rounded-md border border-line-strong bg-surface-3 px-1.5 py-0.5 text-center font-mono text-[10px] text-fg"
                          >
                            {key}
                          </kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          Shortcuts are ignored while you type in a field. Everything in Emanotes is local to
          this browser.
        </p>
      </DialogContent>
    </Dialog>
  );
}
