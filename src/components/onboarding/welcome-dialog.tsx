"use client";

import { useState } from "react";
import {
  CalendarClock,
  Check,
  Command,
  Flame,
  ListTodo,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAppStore } from "@/lib/store";
import { useUiStore } from "@/lib/ui-store";

const STEPS = [
  {
    icon: ListTodo,
    title: "Capture tasks in plain words",
    text: "Type “Write report !p1 45m due 5pm”. Emanotes sets the priority, time and deadline.",
  },
  {
    icon: CalendarClock,
    title: "Plan a calm day",
    text: "Pick your top three tasks and drag them onto a simple timeline.",
  },
  {
    icon: Flame,
    title: "Keep good habits visible",
    text: "Check habits daily and watch your streaks and discipline score grow.",
  },
];

/** One-screen welcome guide shown until the user finishes or skips it. */
export function WelcomeDialog() {
  const onboarded = useAppStore((s) => s.settings.onboarded);
  const checklistDismissed = useAppStore((s) => s.settings.checklistDismissed);
  const tasks = useAppStore((s) => s.tasks);
  const habits = useAppStore((s) => s.habits);
  const projects = useAppStore((s) => s.projects);
  const notes = useAppStore((s) => s.notes);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const seedStarterData = useAppStore((s) => s.seedStarterData);
  const showToast = useUiStore((s) => s.showToast);

  const [busy, setBusy] = useState(false);

  const hasData =
    tasks.length > 0 ||
    habits.length > 0 ||
    projects.length > 0 ||
    notes.some((note) => !note.isDaily);

  async function handleStarter() {
    if (busy) return;
    setBusy(true);
    try {
      await seedStarterData();
      showToast("Starter tasks added. Edit or delete them as you like.", "success");
    } finally {
      setBusy(false);
    }
  }

  async function handleBlank() {
    if (busy) return;
    setBusy(true);
    try {
      await updateSettings({ onboarded: true, checklistDismissed: false });
      showToast("You are all set. Add your first task on Today.", "default");
    } finally {
      setBusy(false);
    }
  }

  async function handleExisting() {
    await updateSettings({ onboarded: true, checklistDismissed });
  }

  return (
    <Dialog
      open={!onboarded}
      onOpenChange={(next) => {
        if (!next) void updateSettings({ onboarded: true });
      }}
    >
      <DialogContent className="content-anim fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[min(520px,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto scroll-thin rounded-2xl border border-line-strong bg-surface p-0 shadow-2xl shadow-black/70">
        <div className="relative overflow-hidden border-b border-line px-5 pb-5 pt-6 sm:px-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(420px_180px_at_0%_0%,color-mix(in_srgb,var(--color-accent)_16%,transparent),transparent_70%)]" />
          <div className="relative flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-strong text-black shadow-lg shadow-accent/25">
              <Command className="h-5 w-5" strokeWidth={2.4} />
            </span>
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">
              Welcome to Emanotes
            </div>
          </div>
          <DialogTitle className="relative mt-4 text-2xl font-bold tracking-tight text-fg">
            A calmer way to run your day.
          </DialogTitle>
          <DialogDescription className="relative mt-1.5 text-sm leading-relaxed text-muted">
            Tasks, time blocks, habits and notes in one private workspace. No account
            needed — everything stays in this browser.
          </DialogDescription>
        </div>

        <div className="px-5 py-5 sm:px-6">
          <ul className="space-y-3.5">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-accent">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg">{step.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">{step.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-5 flex items-start gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            You can change or delete anything later. Export a backup at any time from
            Settings.
          </div>

          <div className="mt-5 flex flex-col gap-2">
            {hasData ? (
              <button
                type="button"
                onClick={() => void handleExisting()}
                className="press btn-primary inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-black transition hover:brightness-105"
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
                Start using Emanotes
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStarter()}
                  className="press btn-primary inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-black transition hover:brightness-105"
                >
                  <Sparkles className="h-4 w-4" />
                  {busy ? "Setting up…" : "Add a few starter tasks"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBlank()}
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface-2 text-sm font-medium text-fg transition hover:border-line-strong hover:bg-surface-3"
                >
                  Start with a blank page
                </button>
                <p className="mt-1 text-center text-[11px] text-muted">
                  Starter tasks are simple examples. You can edit or delete them.
                </p>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
