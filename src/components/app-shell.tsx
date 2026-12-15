"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarClock,
  Command,
  Flame,
  ListTodo,
  NotebookPen,
  Plus,
  Settings,
  Sunrise,
  Sunset,
} from "lucide-react";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { CommandPalette } from "@/components/command/command-palette";
import { LanguageSwitcher } from "@/components/language-switcher";
import { FocusHud } from "@/components/focus/focus-hud";
import { FocusOverlay } from "@/components/focus/focus-overlay";
import { HabitsView } from "@/components/habits/habits-view";
import { NotesView } from "@/components/notes/notes-view";
import { PlannerView } from "@/components/planner/planner-view";
import { EveningWizard } from "@/components/rituals/evening-wizard";
import { MorningWizard } from "@/components/rituals/morning-wizard";
import { TaskDrawer } from "@/components/tasks/task-drawer";
import { TasksView } from "@/components/tasks/tasks-view";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { useNow } from "@/hooks/use-now";
import { useTimerTicker } from "@/hooks/use-timer-ticker";
import {
  formatDayLabel,
  formatLongDate,
  hhmmToMinutes,
  minutesToHHMM,
  todayKey,
} from "@/lib/dates";
import { computeDiscipline, scoreTone } from "@/lib/discipline";
import { scheduleTaskAtNextSlot, startFocus } from "@/lib/focus-actions";
import { findDailyLog, getBacklogTasks } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import { useTimerStore } from "@/lib/timer-store";
import type { Task, ViewId } from "@/lib/types";
import { VIEWS } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const VIEW_ICONS: Record<ViewId, typeof CalendarClock> = {
  planner: CalendarClock,
  tasks: ListTodo,
  notes: NotebookPen,
  habits: Flame,
  analytics: BarChart3,
};

const VIEW_ORDER: ViewId[] = ["planner", "tasks", "notes", "habits", "analytics"];

function useGlobalHotkeys() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const ui = useUiStore.getState();
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === "k") {
        event.preventDefault();
        ui.setCommandOpen(!ui.commandOpen);
        return;
      }
      if (mod || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const editable =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (editable) return;

      const modalOpen =
        ui.commandOpen || ui.morningOpen || ui.eveningOpen || ui.taskDrawerOpen || ui.focusOpen;
      if (modalOpen) return;

      // 1–5: switch views.
      if (["1", "2", "3", "4", "5"].includes(event.key)) {
        event.preventDefault();
        ui.setView(VIEW_ORDER[Number(event.key) - 1]);
        return;
      }

      // N: quick capture.
      if (key === "n") {
        event.preventDefault();
        ui.setCommandOpen(true);
        return;
      }

      // Space: pause / resume / start focus.
      if (event.key === " ") {
        event.preventDefault();
        const timer = useTimerStore.getState();
        if (timer.status === "running") {
          timer.pause();
          return;
        }
        if (timer.status === "paused") {
          timer.resume();
          return;
        }
        const app = useAppStore.getState();
        let task: Task | undefined = ui.selectedTaskId
          ? app.tasks.find((t) => t.id === ui.selectedTaskId)
          : undefined;
        if (!task || task.status === "done") {
          const today = todayKey();
          const log = findDailyLog(app.dailyLogs, today);
          task = log.topThree
            .map((id) => app.tasks.find((t) => t.id === id))
            .find((t): t is Task => !!t && t.status !== "done");
        }
        if (!task) {
          const backlog = getBacklogTasks(app.tasks, app.blocks, todayKey());
          task = backlog.find((t) => t.priority === "P1") ?? backlog[0];
        }
        if (task) {
          startFocus(task.id, "countdown");
        } else {
          ui.showToast("No task to focus. Create a task first.", "warn");
        }
        return;
      }

      // S: schedule the selected task into the next free slot.
      if (key === "s") {
        event.preventDefault();
        const app = useAppStore.getState();
        const task = ui.selectedTaskId
          ? app.tasks.find((t) => t.id === ui.selectedTaskId)
          : undefined;
        if (!task) {
          ui.showToast("Click a task first, then press S to schedule it.", "warn");
          return;
        }
        void scheduleTaskAtNextSlot(task.id, ui.selectedDate);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function Sidebar() {
  const view = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const setMorningOpen = useUiStore((s) => s.setMorningOpen);
  const setEveningOpen = useUiStore((s) => s.setEveningOpen);

  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const habits = useAppStore((s) => s.habits);
  const habitChecks = useAppStore((s) => s.habitChecks);
  const dailyLogs = useAppStore((s) => s.dailyLogs);
  const now = useNow(60000);

  const today = todayKey(now);
  const log = findDailyLog(dailyLogs, today);
  const breakdown = computeDiscipline(today, {
    tasks,
    blocks,
    habits,
    habitChecks,
    dailyLog: log,
  });
  const tone = scoreTone(breakdown.score);

  return (
    <aside className="hidden w-[220px] shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div className="flex items-center gap-2 px-4 pb-3 pt-4">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-accent/15 text-accent">
          <Command className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-bold tracking-tight">Emanotes</div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">
            Discipline OS
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className="mx-3 mb-3 flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-muted transition hover:border-line-strong hover:text-fg"
      >
        <span className="flex items-center gap-2">
          <Plus className="h-3.5 w-3.5" />
          Quick capture
        </span>
        <kbd className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
      </button>

      <nav className="space-y-0.5 px-2" aria-label="Views">
        {VIEWS.map((v) => {
          const Icon = VIEW_ICONS[v.id];
          const active = view === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition",
                active
                  ? "bg-accent/10 font-medium text-accent"
                  : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
              title={`${v.label} (${v.shortcut}) — ${v.hint}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{v.label}</span>
              <kbd className="rounded bg-surface-3 px-1.5 font-mono text-[10px] text-muted">
                {v.shortcut}
              </kbd>
            </button>
          );
        })}
      </nav>

      <div className="mt-4 space-y-1.5 px-3">
        <div className="px-1 text-[10px] font-semibold uppercase tracking-widest text-muted">
          Daily rituals
        </div>
        <button
          type="button"
          onClick={() => setMorningOpen(true)}
          className="flex w-full items-center justify-between rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-fg/90 transition hover:border-line-strong"
        >
          <span className="flex items-center gap-2">
            <Sunrise className="h-3.5 w-3.5 text-amber-300" />
            Morning plan
          </span>
          {log.morningPlanDone ? (
            <span className="text-[10px] font-medium text-emerald-400">done</span>
          ) : (
            <span className="text-[10px] text-muted">start</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setEveningOpen(true)}
          className="flex w-full items-center justify-between rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-fg/90 transition hover:border-line-strong"
        >
          <span className="flex items-center gap-2">
            <Sunset className="h-3.5 w-3.5 text-indigo-300" />
            Evening shutdown
          </span>
          {log.eveningShutdownDone ? (
            <span className="text-[10px] font-medium text-emerald-400">done</span>
          ) : (
            <span className="text-[10px] text-muted">start</span>
          )}
        </button>
      </div>

      <div className="mt-auto p-3">
        <button
          type="button"
          onClick={() => setView("analytics")}
          className="w-full rounded-xl border border-line bg-surface-2 p-3 text-left transition hover:border-line-strong"
          title="Open discipline analytics"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">
              Today&apos;s discipline
            </span>
            <span className="text-[10px] text-muted">{formatDayLabel(today, now)}</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            {breakdown.hasData ? (
              <>
                <span className={cn("text-2xl font-bold tabular-nums", tone.text)}>
                  {breakdown.score}
                </span>
                <span className="text-[11px] text-muted">/ 100 · {tone.label}</span>
              </>
            ) : (
              <span className="text-xs text-muted">No data yet</span>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div
              className={cn("h-full rounded-full transition-all", breakdown.score >= 85 ? "bg-emerald-400" : breakdown.score >= 70 ? "bg-teal-400" : breakdown.score >= 50 ? "bg-amber-400" : "bg-red-400")}
              style={{ width: `${breakdown.hasData ? breakdown.score : 0}%` }}
            />
          </div>
        </button>
        <div className="mt-3 grid grid-cols-2 gap-1 text-[10px] text-muted">
          <span>
            <kbd className="rounded bg-surface-3 px-1 font-mono">N</kbd> new task
          </span>
          <span>
            <kbd className="rounded bg-surface-3 px-1 font-mono">S</kbd> schedule
          </span>
          <span>
            <kbd className="rounded bg-surface-3 px-1 font-mono">Space</kbd> timer
          </span>
          <span>
            <kbd className="rounded bg-surface-3 px-1 font-mono">1–5</kbd> views
          </span>
        </div>
      </div>
    </aside>
  );
}

function SettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const showToast = useUiStore((s) => s.showToast);

  const [dayStart, setDayStart] = useState("06:00");
  const [dayEnd, setDayEnd] = useState("23:00");
  const [slotMinutes, setSlotMinutes] = useState<15 | 30>(15);
  const [pomodoroWork, setPomodoroWork] = useState("50");
  const [pomodoroBreak, setPomodoroBreak] = useState("10");

  useEffect(() => {
    if (!open) return;
    setDayStart(minutesToHHMM(settings.dayStartMinutes));
    setDayEnd(minutesToHHMM(settings.dayEndMinutes));
    setSlotMinutes(settings.slotMinutes);
    setPomodoroWork(String(settings.pomodoroWorkMinutes));
    setPomodoroBreak(String(settings.pomodoroBreakMinutes));
  }, [open, settings]);

  const startMin = hhmmToMinutes(dayStart);
  const endMin = hhmmToMinutes(dayEnd);
  const workMin = Number(pomodoroWork);
  const breakMin = Number(pomodoroBreak);
  const invalidWindow = endMin <= startMin;
  const invalidPomodoro =
    !Number.isFinite(workMin) || !Number.isFinite(breakMin) || workMin < 1 || breakMin < 1;

  const handleSave = async () => {
    if (invalidWindow || invalidPomodoro) return;
    await updateSettings({
      dayStartMinutes: startMin,
      dayEndMinutes: endMin,
      slotMinutes,
      pomodoroWorkMinutes: Math.round(workMin),
      pomodoroBreakMinutes: Math.round(breakMin),
    });
    showToast("Settings saved.", "success");
    onOpenChange(false);
  };

  const inputClass =
    "w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-fg outline-none focus:border-accent/60";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="content-anim fixed left-1/2 top-1/2 z-50 w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line-strong bg-surface p-6 shadow-2xl shadow-black/60">
        <DialogTitle className="text-lg font-bold">Settings</DialogTitle>
        <DialogDescription className="mt-1 text-xs text-muted">
          Configure your waking hours, timeline granularity and Pomodoro intervals.
        </DialogDescription>

        <div className="mt-5 grid grid-cols-2 gap-4">
          <label className="block text-xs text-muted">
            Waking day starts
            <input
              type="time"
              value={dayStart}
              onChange={(e) => setDayStart(e.target.value)}
              className={cn(inputClass, "mt-1")}
            />
          </label>
          <label className="block text-xs text-muted">
            Waking day ends
            <input
              type="time"
              value={dayEnd}
              onChange={(e) => setDayEnd(e.target.value)}
              className={cn(inputClass, "mt-1")}
            />
          </label>
          <label className="block text-xs text-muted">
            Timeline slot size
            <select
              value={slotMinutes}
              onChange={(e) => setSlotMinutes(Number(e.target.value) === 30 ? 30 : 15)}
              className={cn(inputClass, "mt-1")}
            >
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
            </select>
          </label>
          <div />
          <label className="block text-xs text-muted">
            Pomodoro work (minutes)
            <input
              type="number"
              min={1}
              max={180}
              value={pomodoroWork}
              onChange={(e) => setPomodoroWork(e.target.value)}
              className={cn(inputClass, "mt-1")}
            />
          </label>
          <label className="block text-xs text-muted">
            Pomodoro break (minutes)
            <input
              type="number"
              min={1}
              max={60}
              value={pomodoroBreak}
              onChange={(e) => setPomodoroBreak(e.target.value)}
              className={cn(inputClass, "mt-1")}
            />
          </label>
        </div>

        {invalidWindow ? (
          <p className="mt-3 text-xs text-red-400">
            The waking day must end after it starts.
          </p>
        ) : null}
        {invalidPomodoro ? (
          <p className="mt-3 text-xs text-red-400">
            Pomodoro work and break must be at least 1 minute.
          </p>
        ) : null}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-lg border border-line px-3.5 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-fg"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              void handleSave();
            }}
            disabled={invalidWindow || invalidPomodoro}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-black transition hover:bg-accent-strong"
          >
            Save settings
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TopBar() {
  const view = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const openMorning = useUiStore((s) => s.setMorningOpen);
  const openEvening = useUiStore((s) => s.setEveningOpen);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const now = useNow(60000);
  const meta = VIEWS.find((v) => v.id === view) ?? VIEWS[0];

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface/60 px-4">
      <select
        aria-label="Switch view"
        value={view}
        onChange={(e) => setView(e.target.value as ViewId)}
        className="rounded-md border border-line bg-surface-2 px-2 py-1 text-xs md:hidden"
      >
        {VIEWS.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </select>
      <div className="hidden min-w-0 items-baseline gap-2 md:flex">
        <span className="text-sm font-semibold">{meta.label}</span>
        <span className="truncate text-xs text-muted">{meta.hint}</span>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <span className="hidden text-xs text-muted lg:inline">{formatLongDate(todayKey(now))}</span>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-black transition hover:bg-accent-strong"
          title="Quick capture a task (N)"
        >
          <Plus className="h-3.5 w-3.5" />
          New task
          <kbd className="rounded bg-black/15 px-1 font-mono text-[10px]">N</kbd>
        </button>
        <button
          type="button"
          onClick={() => openMorning(true)}
          className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted transition hover:border-line-strong hover:text-fg"
          title="Morning planning ritual"
          aria-label="Open morning planning ritual"
        >
          <Sunrise className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => openEvening(true)}
          className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted transition hover:border-line-strong hover:text-fg"
          title="Evening shutdown ritual"
          aria-label="Open evening shutdown ritual"
        >
          <Sunset className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="grid h-8 w-8 place-items-center rounded-lg border border-line text-muted transition hover:border-line-strong hover:text-fg"
          title="Settings"
          aria-label="Open settings"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </header>
  );
}

function LoadingScreen() {
  return (
    <div className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-bg text-fg">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent/15 text-accent">
        <Command className="h-5 w-5 animate-pulse" />
      </div>
      <div className="text-sm font-semibold tracking-tight">Emanotes</div>
      <div className="text-xs text-muted">Opening your local workspace…</div>
    </div>
  );
}

export function AppShell() {
  const hydrated = useAppStore((s) => s.hydrated);
  const view = useUiStore((s) => s.view);

  useTimerTicker();
  useGlobalHotkeys();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await useAppStore.getState().hydrate();
        if (!cancelled) {
          await useAppStore.getState().ensureDailyNote();
        }
      } catch (error) {
        console.error("Hydration failed", error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!hydrated) {
    return <LoadingScreen />;
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-bg text-fg">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="min-h-0 flex-1 overflow-hidden">
          {view === "planner" && <PlannerView />}
          {view === "tasks" && <TasksView />}
          {view === "notes" && <NotesView />}
          {view === "habits" && <HabitsView />}
          {view === "analytics" && <AnalyticsView />}
        </main>
      </div>

      <TaskDrawer />
      <FocusOverlay />
      <FocusHud />
      <CommandPalette />
      <MorningWizard />
      <EveningWizard />
      <Toast />
    </div>
  );
}
