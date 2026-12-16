"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  BarChart3,
  CalendarClock,
  CircleHelp,
  Command,
  Download,
  Flame,
  Keyboard,
  LayoutDashboard,
  ListTodo,
  NotebookPen,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sunrise,
  Sunset,
  Tablet,
  Timer,
  Upload,
} from "lucide-react";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { CommandPalette } from "@/components/command/command-palette";
import { LanguageSwitcher } from "@/components/language-switcher";
import { FocusHud } from "@/components/focus/focus-hud";
import { FocusOverlay } from "@/components/focus/focus-overlay";
import { HabitsView } from "@/components/habits/habits-view";
import { NotesView } from "@/components/notes/notes-view";
import { WelcomeDialog } from "@/components/onboarding/welcome-dialog";
import { PlannerView } from "@/components/planner/planner-view";
import { EveningWizard } from "@/components/rituals/evening-wizard";
import { MorningWizard } from "@/components/rituals/morning-wizard";
import { TaskDrawer } from "@/components/tasks/task-drawer";
import { TasksView } from "@/components/tasks/tasks-view";
import { TodayView } from "@/components/today/today-view";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProgressRing } from "@/components/ui/progress-ring";
import { ShortcutsDialog } from "@/components/ui/shortcuts-dialog";
import { Toast } from "@/components/ui/toast";
import { useNow } from "@/hooks/use-now";
import { useTimerTicker } from "@/hooks/use-timer-ticker";
import {
  formatDateTime,
  formatDayLabel,
  formatLongDate,
  hhmmToMinutes,
  minutesToHHMM,
  todayKey,
} from "@/lib/dates";
import {
  initDevice,
  requestPersistentStorage,
  shortDeviceId,
  wasStoragePersisted,
  type DeviceProfile,
} from "@/lib/device";
import { computeDiscipline, scoreTone } from "@/lib/discipline";
import { scheduleTaskAtNextSlot, startFocus } from "@/lib/focus-actions";
import { findDailyLog, getBacklogTasks } from "@/lib/selectors";
import { flushMirror, useAppStore } from "@/lib/store";
import { restoreTimer, useTimerStore } from "@/lib/timer-store";
import type { AccentId, Task, ViewId } from "@/lib/types";
import { ACCENTS, ACCENT_META, applyAccent, VIEWS } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const VIEW_ICONS: Record<ViewId, typeof CalendarClock> = {
  today: LayoutDashboard,
  planner: CalendarClock,
  tasks: ListTodo,
  notes: NotebookPen,
  habits: Flame,
  analytics: BarChart3,
};

const VIEW_ORDER: ViewId[] = VIEWS.map((v) => v.id);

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

      // Any open dialog (task drawer, settings, projects, ...) owns the keyboard.
      let dialogOpen = false;
      try {
        dialogOpen = document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
      } catch {
        dialogOpen = false;
      }

      // ?: toggle the shortcuts sheet.
      if (event.key === "?") {
        if (
          dialogOpen ||
          ui.commandOpen ||
          ui.taskDrawerOpen ||
          ui.focusOpen ||
          ui.morningOpen ||
          ui.eveningOpen ||
          ui.settingsOpen
        ) {
          return;
        }
        event.preventDefault();
        ui.setShortcutsOpen(!ui.shortcutsOpen);
        return;
      }

      const modalOpen =
        dialogOpen ||
        ui.commandOpen ||
        ui.morningOpen ||
        ui.eveningOpen ||
        ui.taskDrawerOpen ||
        ui.focusOpen ||
        ui.settingsOpen ||
        ui.shortcutsOpen ||
        !useAppStore.getState().settings.onboarded;
      if (modalOpen) return;

      // Space belongs to the focused control (button, link, tree row, card, tab...).
      if (
        event.key === " " &&
        target &&
        target.closest(
          'button, a[href], summary, [role="button"], [role="treeitem"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="switch"], [role="slider"], [role="tree"]',
        )
      ) {
        return;
      }

      // 1–6: switch views.
      const viewIndex = ["1", "2", "3", "4", "5", "6"].indexOf(event.key);
      if (viewIndex !== -1) {
        event.preventDefault();
        const nextView = VIEW_ORDER[viewIndex];
        if (nextView) ui.setView(nextView);
        return;
      }

      // T: jump to today in the planner.
      if (key === "t") {
        event.preventDefault();
        ui.setSelectedDate(todayKey());
        ui.setView("planner");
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

function ThemeSync() {
  const accent = useAppStore((s) => s.settings.accent);
  useEffect(() => {
    applyAccent(accent ?? "emerald");
  }, [accent]);
  return null;
}

function Sidebar() {
  const view = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const setMorningOpen = useUiStore((s) => s.setMorningOpen);
  const setEveningOpen = useUiStore((s) => s.setEveningOpen);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);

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
  const openTaskCount = tasks.filter((t) => t.status !== "done").length;

  return (
    <aside className="scroll-thin hidden w-[232px] shrink-0 flex-col overflow-y-auto border-r border-line bg-surface/40 px-3 py-4 lg:flex">
      <div className="flex items-center gap-2.5 px-1.5 pb-5">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-black">
          <Command className="h-4 w-4" strokeWidth={2.4} />
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-tight">Emanotes</div>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
            <ShieldCheck className="h-3 w-3 text-accent" />
            Saved on this device
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className="press mb-5 flex items-center justify-between rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-xs font-medium text-muted transition hover:border-line-strong hover:text-fg"
      >
        <span className="flex items-center gap-2">
          <Plus className="h-3.5 w-3.5 text-accent" />
          Quick capture
        </span>
        <kbd className="rounded border border-line bg-surface-3 px-1.5 py-0.5 font-mono text-[10px]">
          ⌘K
        </kbd>
      </button>

      <div className="px-2.5 pb-1.5 text-[11px] font-medium text-muted">Workspace</div>
      <nav className="space-y-0.5" aria-label="Views">
        {VIEWS.map((v) => {
          const Icon = VIEW_ICONS[v.id];
          const active = view === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              aria-current={active ? "page" : undefined}
              aria-label={v.label}
              title={`${v.label} (${v.shortcut}) — ${v.hint}`}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition",
                active
                  ? "bg-surface-2 font-medium text-fg"
                  : "text-muted hover:bg-surface-2/60 hover:text-fg",
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", active ? "text-accent" : "")} />
              <span className="flex-1">{v.label}</span>
              {v.id === "tasks" && openTaskCount > 0 ? (
                <span className="text-[11px] font-medium tabular-nums text-muted">
                  {openTaskCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="mt-6 px-2.5 pb-1.5 text-[11px] font-medium text-muted">Routines</div>
      <div className="space-y-0.5">
        <button
          type="button"
          onClick={() => setMorningOpen(true)}
          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] text-muted transition hover:bg-surface-2/60 hover:text-fg"
        >
          <span className="flex items-center gap-2.5">
            <Sunrise className="h-4 w-4 text-amber-300/90" />
            Morning plan
          </span>
          {log.morningPlanDone ? (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Done today" />
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setEveningOpen(true)}
          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] text-muted transition hover:bg-surface-2/60 hover:text-fg"
        >
          <span className="flex items-center gap-2.5">
            <Sunset className="h-4 w-4 text-indigo-300/90" />
            Evening shutdown
          </span>
          {log.eveningShutdownDone ? (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Done today" />
          ) : null}
        </button>
      </div>

      <div className="mt-auto space-y-2.5 pt-5">
        <button
          type="button"
          onClick={() => setView("analytics")}
          className="w-full rounded-xl border border-line bg-surface p-3 text-left transition hover:border-line-strong"
          title="Open discipline analytics"
        >
          <div className="flex items-center gap-3">
            <ProgressRing
              value={breakdown.hasData ? breakdown.score / 100 : 0}
              size={44}
              stroke={4.5}
              className={breakdown.hasData ? tone.text : "text-muted"}
              ariaLabel="Today's discipline score"
            >
              <span className="text-[11px] font-bold tabular-nums">
                {breakdown.hasData ? breakdown.score : "—"}
              </span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-fg">Today&apos;s discipline</div>
              <div className="mt-0.5 text-[11px] text-muted">
                {breakdown.hasData ? tone.label : "No data yet"}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-muted">
                {formatDayLabel(today, now)}
              </div>
            </div>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line text-xs font-medium text-muted transition hover:border-line-strong hover:text-fg"
          >
            <Settings className="h-3.5 w-3.5" />
            Settings
          </button>
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line text-xs font-medium text-muted transition hover:border-line-strong hover:text-fg"
          >
            <CircleHelp className="h-3.5 w-3.5" />
            Shortcuts
          </button>
        </div>
      </div>
    </aside>
  );
}

function BottomNav() {
  const view = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);

  return (
    <nav
      aria-label="Views"
      className="glass relative z-40 shrink-0 border-t border-line lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-6 gap-1 px-1.5 py-1.5">
        {VIEWS.map((v) => {
          const Icon = VIEW_ICONS[v.id];
          const active = view === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              aria-current={active ? "page" : undefined}
              aria-label={v.label}
              title={`${v.label} (${v.shortcut})`}
              className={cn(
                "relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[11px] font-medium transition",
                active
                  ? "text-fg"
                  : "text-muted active:bg-surface-2 active:text-fg",
              )}
            >
              {active ? (
                <span
                  aria-hidden
                  className="absolute top-0 h-[2px] w-6 rounded-full bg-accent"
                />
              ) : null}
              <Icon className={cn("h-5 w-5", active && "text-accent")} />
              <span className="max-w-full truncate leading-none">{v.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function SettingsDialog() {
  const open = useUiStore((s) => s.settingsOpen);
  const setOpen = useUiStore((s) => s.setSettingsOpen);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const savedAt = useAppStore((s) => s.savedAt);
  const tasks = useAppStore((s) => s.tasks);
  const notes = useAppStore((s) => s.notes);
  const habits = useAppStore((s) => s.habits);
  const blocks = useAppStore((s) => s.blocks);
  const showToast = useUiStore((s) => s.showToast);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [device, setDevice] = useState<DeviceProfile | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [dayStart, setDayStart] = useState("06:00");
  const [dayEnd, setDayEnd] = useState("23:00");
  const [slotMinutes, setSlotMinutes] = useState<15 | 30>(15);
  const [pomodoroWork, setPomodoroWork] = useState("50");
  const [pomodoroBreak, setPomodoroBreak] = useState("10");
  const [accent, setAccent] = useState<AccentId>("emerald");

  useEffect(() => {
    if (!open) return;
    setDayStart(minutesToHHMM(settings.dayStartMinutes));
    setDayEnd(minutesToHHMM(settings.dayEndMinutes));
    setSlotMinutes(settings.slotMinutes);
    setPomodoroWork(String(settings.pomodoroWorkMinutes));
    setPomodoroBreak(String(settings.pomodoroBreakMinutes));
    setAccent(settings.accent ?? "emerald");
    setDevice(initDevice());
    let active = true;
    void wasStoragePersisted().then((value) => {
      if (active) setPersisted(value);
    });
    return () => {
      active = false;
    };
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
      accent,
    });
    showToast("Settings saved.", "success");
    setOpen(false);
  };

  const handleExport = () => {
    const json = useAppStore.getState().exportData();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `emanotes-backup-${todayKey()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("Backup file downloaded.", "success");
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (
      !window.confirm(
        "Import this backup? It replaces all tasks, notes, habits and settings in this browser.",
      )
    ) {
      return;
    }
    try {
      const text = await file.text();
      const result = await useAppStore.getState().importData(text);
      if (result.ok) {
        showToast("Backup restored.", "success");
        setOpen(false);
      } else {
        showToast(result.error ?? "Could not import this file.", "warn");
      }
    } catch {
      showToast("Could not read this file.", "warn");
    }
  };

  const inputClass =
    "w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-fg outline-none transition focus:border-accent/60";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="content-anim fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[min(540px,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto scroll-thin rounded-2xl border border-line-strong bg-surface p-5 shadow-2xl shadow-black/60 sm:p-6">
        <div>
          <DialogTitle className="text-lg font-semibold tracking-tight">Settings</DialogTitle>
          <DialogDescription className="mt-0.5 text-xs text-muted">
            Waking hours, focus timer, theme, device and backups.
          </DialogDescription>
        </div>

        <section className="mt-5 rounded-xl border border-line bg-surface-2/40 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-fg/90">
            <Timer className="h-3.5 w-3.5 text-muted" />
            Day &amp; focus
          </h3>
          <div className="mt-2.5 grid grid-cols-2 gap-3 sm:gap-4">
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
        </section>

        <section className="mt-3 rounded-xl border border-line bg-surface-2/40 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-fg/90">
            <Palette className="h-3.5 w-3.5 text-muted" />
            Accent theme
          </h3>
          <div className="mt-2.5 grid grid-cols-5 gap-2">
            {ACCENTS.map((id) => {
              const meta = ACCENT_META[id];
              const active = accent === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAccent(id)}
                  aria-pressed={active}
                  aria-label={`${meta.label} accent`}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border p-2 text-[10px] font-medium transition",
                    active
                      ? "border-accent/60 bg-surface-2 text-fg"
                      : "border-line bg-surface-2/50 text-muted hover:border-line-strong hover:text-fg",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-6 w-6 place-items-center rounded-full shadow-inner",
                      active && "ring-2 ring-white/80 ring-offset-2 ring-offset-surface",
                    )}
                    style={{ backgroundColor: meta.base }}
                  >
                    {active ? (
                      <Sparkles className="h-3 w-3 text-black/70" strokeWidth={2.5} />
                    ) : null}
                  </span>
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-3 rounded-xl border border-line bg-surface-2/40 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-fg/90">
            <Tablet className="h-3.5 w-3.5 text-muted" />
            This device
          </h3>
          <div className="mt-2.5 flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-accent">
              <Tablet className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-fg">
                {device?.name ?? "This device"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Device {device ? shortDeviceId(device.id) : "—"}
                {device?.screen ? ` · ${device.screen}` : ""}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              <ShieldCheck className="h-3 w-3" />
              {persisted ? "Kept on device" : "Kept in browser"}
            </span>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
            {tasks.length} tasks · {notes.length} notes · {habits.length} habits ·{" "}
            {blocks.length} blocks
            {savedAt ? ` · last saved ${formatDateTime(savedAt)}` : ""}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Your work is tied to this device and loads again when you return. To use it
            on another device, export a backup below and import it there.
          </p>
        </section>

        <section className="mt-3 rounded-xl border border-line bg-surface-2/40 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-fg/90">
            <Download className="h-3.5 w-3.5 text-muted" />
            Data &amp; backup
          </h3>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Your work is saved on this device automatically. Export a JSON backup to keep
            a copy or move it to another device, or restore a previous backup.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition hover:border-accent/50 hover:text-accent"
            >
              <Download className="h-3.5 w-3.5" />
              Export backup
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition hover:border-accent/50 hover:text-accent"
            >
              <Upload className="h-3.5 w-3.5" />
              Import backup
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
              aria-label="Choose backup file"
            />
          </div>
        </section>

        <section className="mt-3 rounded-xl border border-line bg-surface-2/40 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-fg/90">
            <CircleHelp className="h-3.5 w-3.5 text-muted" />
            Help
          </h3>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                void updateSettings({ onboarded: false, checklistDismissed: false });
                setOpen(false);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition hover:border-accent/50 hover:text-accent"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Show welcome guide
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setShortcutsOpen(true);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-fg transition hover:border-accent/50 hover:text-accent"
            >
              <Keyboard className="h-3.5 w-3.5" />
              Keyboard shortcuts
            </button>
          </div>
        </section>

        {invalidWindow ? (
          <p className="mt-3 text-xs text-red-400">
            The waking day must end after it starts.
          </p>
        ) : null}
        {invalidPomodoro ? (
          <p className="mt-2 text-xs text-red-400">
            Pomodoro work and break must be at least 1 minute.
          </p>
        ) : null}

        <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-10 rounded-xl border border-line px-3.5 text-sm text-muted transition hover:bg-surface-2 hover:text-fg"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={invalidWindow || invalidPomodoro}
            className="press btn-primary h-10 rounded-xl px-4 text-sm font-semibold text-black transition hover:brightness-105 disabled:shadow-none"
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
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const now = useNow(60000);
  const meta = VIEWS.find((v) => v.id === view) ?? VIEWS[0];

  return (
    <header
      className="glass flex min-h-14 shrink-0 items-center gap-2 border-b border-line px-3 sm:gap-3 sm:px-5"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="truncate text-[15px] font-semibold tracking-tight">
          {meta.label}
        </span>
        <span className="hidden truncate text-xs text-muted xl:inline">{meta.hint}</span>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <LanguageSwitcher />
        <span className="hidden text-xs text-muted xl:inline">
          {formatLongDate(todayKey(now))}
        </span>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden h-10 items-center gap-2 rounded-xl border border-line bg-surface-2/50 px-3 text-xs text-muted transition hover:border-line-strong hover:text-fg md:flex"
          title="Search tasks and notes, or create a task (⌘K)"
        >
          <Search className="h-3.5 w-3.5" />
          Search or add…
          <kbd className="rounded border border-line bg-surface-3 px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
        </button>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface-2/50 text-muted transition hover:border-line-strong hover:text-fg md:hidden"
          title="Search or create (⌘K)"
          aria-label="Search or create a task"
        >
          <Search className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="press btn-primary flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition hover:brightness-105"
          title="Quick capture a task (N)"
          aria-label="New task"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New task</span>
          <span className="sm:hidden">New</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="grid h-10 w-10 place-items-center rounded-xl border border-line text-muted transition hover:border-line-strong hover:bg-surface-2 hover:text-fg"
          title="Settings"
          aria-label="Open settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

function LoadingScreen() {
  return (
    <div className="app-bg flex h-dvh w-full flex-col items-center justify-center gap-3 text-fg">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-black">
        <Command className="h-5 w-5" strokeWidth={2.4} />
      </div>
      <div className="text-base font-semibold tracking-tight">Emanotes</div>
      <div className="text-xs text-muted">Opening your workspace…</div>
    </div>
  );
}

export function AppShell() {
  const hydrated = useAppStore((s) => s.hydrated);
  const view = useUiStore((s) => s.view);

  useTimerTicker();
  useGlobalHotkeys();

  useEffect(() => {
    // Remember this device and ask the browser to keep the workspace data.
    initDevice();
    void requestPersistentStorage();
    const flush = () => flushMirror();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushMirror();
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await useAppStore.getState().hydrate();
        if (!cancelled) {
          restoreTimer();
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
    <div className="app-bg flex h-dvh w-full overflow-hidden text-fg">
      <ThemeSync />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="min-h-0 flex-1 overflow-hidden">
          {view === "today" && <TodayView />}
          {view === "planner" && <PlannerView />}
          {view === "tasks" && <TasksView />}
          {view === "notes" && <NotesView />}
          {view === "habits" && <HabitsView />}
          {view === "analytics" && <AnalyticsView />}
        </main>
        <BottomNav />
      </div>

      <TaskDrawer />
      <FocusOverlay />
      <FocusHud />
      <CommandPalette />
      <MorningWizard />
      <EveningWizard />
      <SettingsDialog />
      <ShortcutsDialog />
      <WelcomeDialog />
      <Toast />
    </div>
  );
}
