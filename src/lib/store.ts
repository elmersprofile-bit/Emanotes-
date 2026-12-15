import { create } from "zustand";
import { DEFAULT_SETTINGS, getDB } from "./db";
import { toDateKey } from "./dates";
import { buildJournalHtml, journalTitle } from "./journal";
import { mirrorHasWork, readMirror, writeMirror } from "./local-mirror";
import { buildNextRecurringTask } from "./recurrence";
import { defaultDailyLog, findDailyLog, isTaskBlocked } from "./selectors";
import type {
  DailyLog,
  FocusSession,
  Habit,
  HabitCheck,
  NewNoteInput,
  Note,
  Project,
  Settings,
  Task,
  TaskInput,
  TimeBlock,
} from "./types";
import { clamp, round1, uid } from "./utils";

export interface AppState {
  hydrated: boolean;
  tasks: Task[];
  blocks: TimeBlock[];
  sessions: FocusSession[];
  habits: Habit[];
  habitChecks: HabitCheck[];
  dailyLogs: DailyLog[];
  notes: Note[];
  projects: Project[];
  settings: Settings;
  /** Timestamp of the latest local save (IndexedDB + safety copy). */
  savedAt: string | null;

  hydrate: () => Promise<void>;

  addTask: (input: TaskInput) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  /** Returns false when the task is blocked by an open dependency. */
  toggleTask: (id: string) => Promise<boolean>;
  addSubtask: (taskId: string, title: string, parentId?: string | null) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  reorderBacklog: (orderedIds: string[]) => Promise<void>;

  scheduleTask: (
    taskId: string,
    date: string,
    startMinutes: number,
    options?: { durationMinutes?: number },
  ) => Promise<TimeBlock | null>;
  moveBlock: (blockId: string, startMinutes: number, date?: string) => Promise<void>;
  resizeBlock: (blockId: string, durationMinutes: number) => Promise<void>;
  unscheduleTask: (taskId: string) => Promise<void>;

  addHabit: (input: { name: string; color: string; schedule: number[] }) => Promise<Habit>;
  deleteHabit: (id: string) => Promise<void>;
  toggleHabit: (habitId: string, date: string) => Promise<void>;

  saveDailyLog: (date: string, patch: Partial<DailyLog>) => Promise<DailyLog>;
  addScratchpadItem: (date: string, text: string) => Promise<void>;
  toggleScratchpadTriaged: (date: string, itemId: string) => Promise<void>;
  deleteScratchpadItem: (date: string, itemId: string) => Promise<void>;
  promoteScratchpadItem: (date: string, itemId: string) => Promise<void>;

  addNote: (input?: NewNoteInput) => Promise<Note>;
  updateNote: (id: string, patch: Partial<Note>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  ensureDailyNote: (date?: string) => Promise<Note>;
  refreshDailyNote: (date?: string) => Promise<void>;

  addProject: (input: { name: string; color: string }) => Promise<Project>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  /** Add a few real starter tasks, blocks and habits for a new user. */
  seedStarterData: () => Promise<void>;

  recordFocusSession: (session: FocusSession, minutes: number) => Promise<void>;

  /** Serialize all local data as a JSON backup string. */
  exportData: () => string;
  /** Replace all local data with a backup JSON string. */
  importData: (json: string) => Promise<{ ok: boolean; error?: string }>;
}

function nowIso(): string {
  return new Date().toISOString();
}

/** ISO timestamp for a local date key plus a day offset and a local time. */
function addDaysIso(baseKey: string, days: number, hours: number, minutes: number): string {
  const [year, month, day] = baseKey.split("-").map(Number);
  return new Date(year, month - 1, day + days, hours, minutes, 0, 0).toISOString();
}

export const useAppStore = create<AppState>()((set, get) => ({
  hydrated: false,
  tasks: [],
  blocks: [],
  sessions: [],
  habits: [],
  habitChecks: [],
  dailyLogs: [],
  notes: [],
  projects: [],
  settings: DEFAULT_SETTINGS,
  savedAt: null,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const db = getDB();
      const [tasks, blocks, sessions, habits, habitChecks, dailyLogs, notes, projects, settingsRows] =
        await Promise.all([
          db.tasks.toArray(),
          db.blocks.toArray(),
          db.sessions.toArray(),
          db.habits.toArray(),
          db.habitChecks.toArray(),
          db.dailyLogs.toArray(),
          db.notes.toArray(),
          db.projects.toArray(),
          db.settings.toArray(),
        ]);
      const stored = settingsRows.find((r) => r.key === "app")?.value;
      const settings: Settings = stored
        ? { ...DEFAULT_SETTINGS, ...stored }
        : { ...DEFAULT_SETTINGS };
      // Existing workspaces that predate the welcome guide skip onboarding.
      const hasWorkspaceData =
        tasks.length > 0 ||
        habits.length > 0 ||
        projects.length > 0 ||
        notes.some((n) => !n.isDaily);
      if (stored && stored.onboarded === undefined && hasWorkspaceData) {
        settings.onboarded = true;
        settings.checklistDismissed = true;
      }

      // If the database came back empty but the local safety copy has work
      // (for example after the browser cleared only IndexedDB), restore it.
      const dbHasWork =
        tasks.length > 0 ||
        blocks.length > 0 ||
        sessions.length > 0 ||
        habits.length > 0 ||
        habitChecks.length > 0 ||
        projects.length > 0 ||
        notes.some((n) => !n.isDaily) ||
        dailyLogs.some(
          (log) =>
            log.topThree.length > 0 ||
            log.completedTaskIds.length > 0 ||
            log.missedTaskIds.length > 0 ||
            log.scratchpad.length > 0 ||
            log.reflection.trim().length > 0,
        );
      if (!dbHasWork) {
        const mirror = readMirror();
        if (mirror && mirrorHasWork(mirror.backup)) {
          const restored = await get().importData(mirror.backup);
          if (restored.ok) {
            set({ hydrated: true, savedAt: mirror.savedAt });
            flushMirror();
            return;
          }
        }
      }

      set({
        tasks,
        blocks,
        sessions,
        habits,
        habitChecks,
        dailyLogs,
        notes,
        projects,
        settings,
        hydrated: true,
      });
      flushMirror();
    } catch (error) {
      console.error("Failed to load the local database", error);
      // Do not overwrite a good local safety copy when the database is unavailable.
      mirrorBlocked = true;
      set({ hydrated: true, savedAt: readMirror()?.savedAt ?? null });
    }
  },

  // ---------------------------------------------------------------- Tasks
  addTask: async (input) => {
    const state = get();
    const db = getDB();
    const now = nowIso();
    const maxOrder = state.tasks.reduce((max, t) => Math.max(max, t.order), -1);
    const task: Task = {
      id: uid(),
      title: input.title.trim() || "Untitled task",
      notes: input.notes ?? "",
      estimateMinutes: Math.max(1, Math.round(input.estimateMinutes ?? 30)),
      actualMinutes: input.actualMinutes ?? 0,
      deadline: input.deadline ?? null,
      priority: input.priority ?? "P3",
      energy: input.energy ?? "medium",
      tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
      projectId: input.projectId ?? null,
      subtasks: input.subtasks ?? [],
      blockedBy: input.blockedBy ?? [],
      recurrence: input.recurrence ?? null,
      status: input.status ?? "todo",
      completedAt: null,
      completedOnTime: null,
      varianceMinutes: null,
      spawnedTaskId: null,
      createdAt: now,
      updatedAt: now,
      order: maxOrder + 1,
    };
    set({ tasks: [...state.tasks, task] });
    await db.tasks.put(task);
    return task;
  },

  updateTask: async (id, patch) => {
    const state = get();
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    const updated: Task = {
      ...task,
      ...patch,
      id: task.id,
      createdAt: task.createdAt,
      updatedAt: nowIso(),
    };
    if (typeof updated.estimateMinutes === "number") {
      updated.estimateMinutes = Math.max(1, Math.round(updated.estimateMinutes));
    }
    set({ tasks: state.tasks.map((t) => (t.id === id ? updated : t)) });
    await getDB().tasks.put(updated);
  },

  deleteTask: async (id) => {
    const state = get();
    const db = getDB();
    const target = state.tasks.find((t) => t.id === id);
    if (!target) return;
    const now = nowIso();

    const changedDeps: Task[] = [];
    const remainingTasks = state.tasks
      .filter((t) => t.id !== id)
      .map((t) => {
        if (!t.blockedBy.includes(id)) return t;
        const updated = { ...t, blockedBy: t.blockedBy.filter((b) => b !== id), updatedAt: now };
        changedDeps.push(updated);
        return updated;
      });

    const removedBlocks = state.blocks.filter((b) => b.taskId === id);
    const changedLogs: DailyLog[] = [];
    const nextLogs = state.dailyLogs.map((log) => {
      const has =
        log.completedTaskIds.includes(id) ||
        log.missedTaskIds.includes(id) ||
        log.topThree.includes(id);
      if (!has) return log;
      const updated: DailyLog = {
        ...log,
        completedTaskIds: log.completedTaskIds.filter((x) => x !== id),
        missedTaskIds: log.missedTaskIds.filter((x) => x !== id),
        topThree: log.topThree.filter((x) => x !== id),
        updatedAt: now,
      };
      changedLogs.push(updated);
      return updated;
    });

    set({
      tasks: remainingTasks,
      blocks: state.blocks.filter((b) => b.taskId !== id),
      dailyLogs: nextLogs,
    });

    await db.tasks.delete(id);
    if (removedBlocks.length > 0) await db.blocks.bulkDelete(removedBlocks.map((b) => b.id));
    if (changedDeps.length > 0) await db.tasks.bulkPut(changedDeps);
    if (changedLogs.length > 0) await db.dailyLogs.bulkPut(changedLogs);
  },

  toggleTask: async (id) => {
    const state = get();
    const db = getDB();
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return false;

    const now = new Date();
    const iso = now.toISOString();
    const date = toDateKey(now);

    if (task.status !== "done") {
      if (isTaskBlocked(task, state.tasks)) return false;

      const log = findDailyLog(state.dailyLogs, date);
      const updatedLog: DailyLog = {
        ...log,
        completedTaskIds: Array.from(new Set([...log.completedTaskIds, id])),
        missedTaskIds: log.missedTaskIds.filter((x) => x !== id),
        updatedAt: iso,
      };

      let done: Task = {
        ...task,
        status: "done",
        completedAt: iso,
        completedOnTime: task.deadline
          ? now.getTime() <= new Date(task.deadline).getTime()
          : true,
        varianceMinutes: Math.round(task.actualMinutes) - task.estimateMinutes,
        updatedAt: iso,
      };

      const maxOrder = state.tasks.reduce((max, t) => Math.max(max, t.order), -1);
      const spawned = buildNextRecurringTask(task, now, maxOrder + 1);
      let nextTasks = state.tasks.map((t) => (t.id === id ? done : t));
      if (spawned) {
        done = { ...done, spawnedTaskId: spawned.id };
        nextTasks = [...nextTasks.map((t) => (t.id === id ? done : t)), spawned];
        await db.tasks.put(spawned);
      }

      set({
        tasks: nextTasks,
        dailyLogs: [...state.dailyLogs.filter((l) => l.date !== date), updatedLog],
      });
      await db.tasks.put(done);
      await db.dailyLogs.put(updatedLog);
      return true;
    }

    // Undo completion.
    const changedLogs: DailyLog[] = [];
    const nextLogs = state.dailyLogs.map((log) => {
      if (!log.completedTaskIds.includes(id)) return log;
      const updated = {
        ...log,
        completedTaskIds: log.completedTaskIds.filter((x) => x !== id),
        updatedAt: iso,
      };
      changedLogs.push(updated);
      return updated;
    });

    let nextTasks = state.tasks;
    let spawnedToDelete: Task | null = null;
    if (task.spawnedTaskId) {
      const spawned = nextTasks.find((t) => t.id === task.spawnedTaskId);
      if (spawned && spawned.status !== "done") {
        spawnedToDelete = spawned;
        nextTasks = nextTasks.filter((t) => t.id !== spawned.id);
      }
    }

    const reopened: Task = {
      ...task,
      status: task.actualMinutes > 0 ? "in_progress" : "todo",
      completedAt: null,
      completedOnTime: null,
      varianceMinutes: null,
      spawnedTaskId: null,
      updatedAt: iso,
    };
    nextTasks = nextTasks.map((t) => (t.id === id ? reopened : t));

    set({ tasks: nextTasks, dailyLogs: nextLogs });
    await db.tasks.put(reopened);
    if (changedLogs.length > 0) await db.dailyLogs.bulkPut(changedLogs);
    if (spawnedToDelete) {
      await db.tasks.delete(spawnedToDelete.id);
      const spawnedBlocks = state.blocks.filter((b) => b.taskId === (spawnedToDelete as Task).id);
      if (spawnedBlocks.length > 0) {
        set({ blocks: get().blocks.filter((b) => b.taskId !== (spawnedToDelete as Task).id) });
        await db.blocks.bulkDelete(spawnedBlocks.map((b) => b.id));
      }
    }
    return true;
  },

  addSubtask: async (taskId, title, parentId = null) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;
    const subtasks = [
      ...task.subtasks,
      { id: uid(), title: trimmed, done: false, parentId: parentId ?? null },
    ];
    await get().updateTask(taskId, { subtasks });
  },

  toggleSubtask: async (taskId, subtaskId) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;
    const subtasks = task.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, done: !s.done } : s,
    );
    await get().updateTask(taskId, { subtasks });
  },

  deleteSubtask: async (taskId, subtaskId) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;
    const remove = new Set<string>([subtaskId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const s of task.subtasks) {
        if (s.parentId && remove.has(s.parentId) && !remove.has(s.id)) {
          remove.add(s.id);
          changed = true;
        }
      }
    }
    const subtasks = task.subtasks.filter((s) => !remove.has(s.id));
    await get().updateTask(taskId, { subtasks });
  },

  reorderBacklog: async (orderedIds) => {
    const state = get();
    const db = getDB();
    const index = new Map(orderedIds.map((id, i) => [id, i]));
    const changed: Task[] = [];
    const tasks = state.tasks.map((t) => {
      const nextOrder = index.get(t.id);
      if (nextOrder === undefined || nextOrder === t.order) return t;
      const updated = { ...t, order: nextOrder, updatedAt: nowIso() };
      changed.push(updated);
      return updated;
    });
    if (changed.length === 0) return;
    set({ tasks });
    await db.tasks.bulkPut(changed);
  },

  // --------------------------------------------------------------- Blocks
  scheduleTask: async (taskId, date, startMinutes, options) => {
    const state = get();
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return null;
    const db = getDB();
    const slot = state.settings.slotMinutes;
    const rawDuration = options?.durationMinutes ?? task.estimateMinutes;
    const duration = Math.max(slot, Math.ceil(rawDuration / slot) * slot);
    const start = clamp(Math.round(startMinutes), 0, 1440 - slot);
    const finalDuration = Math.min(duration, 1440 - start);
    const oldBlocks = state.blocks.filter((b) => b.taskId === taskId);
    const block: TimeBlock = {
      id: uid(),
      taskId,
      date,
      startMinutes: start,
      durationMinutes: finalDuration,
      createdAt: nowIso(),
    };
    set({ blocks: [...state.blocks.filter((b) => b.taskId !== taskId), block] });
    if (oldBlocks.length > 0) await db.blocks.bulkDelete(oldBlocks.map((b) => b.id));
    await db.blocks.put(block);
    return block;
  },

  moveBlock: async (blockId, startMinutes, date) => {
    const state = get();
    const block = state.blocks.find((b) => b.id === blockId);
    if (!block) return;
    const slot = state.settings.slotMinutes;
    const start = clamp(
      Math.round(startMinutes / slot) * slot,
      0,
      1440 - block.durationMinutes,
    );
    const targetDate = date ?? block.date;
    if (start === block.startMinutes && targetDate === block.date) return;
    const updated: TimeBlock = { ...block, startMinutes: start, date: targetDate };
    set({ blocks: state.blocks.map((b) => (b.id === blockId ? updated : b)) });
    await getDB().blocks.put(updated);
  },

  resizeBlock: async (blockId, durationMinutes) => {
    const state = get();
    const block = state.blocks.find((b) => b.id === blockId);
    if (!block) return;
    const slot = state.settings.slotMinutes;
    const maxDuration = 1440 - block.startMinutes;
    const duration = clamp(
      Math.max(slot, Math.round(durationMinutes / slot) * slot),
      slot,
      maxDuration,
    );
    if (duration === block.durationMinutes) return;

    const updatedBlock: TimeBlock = { ...block, durationMinutes: duration };
    const task = state.tasks.find((t) => t.id === block.taskId);
    let updatedTask: Task | null = null;
    if (task) {
      updatedTask = { ...task, estimateMinutes: duration, updatedAt: nowIso() };
    }
    set({
      blocks: state.blocks.map((b) => (b.id === blockId ? updatedBlock : b)),
      tasks: updatedTask
        ? state.tasks.map((t) => (t.id === updatedTask!.id ? updatedTask! : t))
        : state.tasks,
    });
    const db = getDB();
    await db.blocks.put(updatedBlock);
    if (updatedTask) await db.tasks.put(updatedTask);
  },

  unscheduleTask: async (taskId) => {
    const state = get();
    const blocks = state.blocks.filter((b) => b.taskId === taskId);
    if (blocks.length === 0) return;
    set({ blocks: state.blocks.filter((b) => b.taskId !== taskId) });
    await getDB().blocks.bulkDelete(blocks.map((b) => b.id));
  },

  // --------------------------------------------------------------- Habits
  addHabit: async (input) => {
    const name = input.name.trim();
    const now = nowIso();
    const habit: Habit = {
      id: uid(),
      name: name || "New habit",
      color: input.color,
      schedule:
        input.schedule.length > 0
          ? Array.from(new Set(input.schedule)).sort()
          : [0, 1, 2, 3, 4, 5, 6],
      createdAt: now,
      archived: false,
    };
    const state = get();
    set({ habits: [...state.habits, habit] });
    await getDB().habits.put(habit);
    return habit;
  },

  deleteHabit: async (id) => {
    const state = get();
    const db = getDB();
    const checks = state.habitChecks.filter((c) => c.habitId === id);
    set({
      habits: state.habits.filter((h) => h.id !== id),
      habitChecks: state.habitChecks.filter((c) => c.habitId !== id),
    });
    await db.habits.delete(id);
    if (checks.length > 0) await db.habitChecks.bulkDelete(checks.map((c) => c.id));
  },

  toggleHabit: async (habitId, date) => {
    const state = get();
    const db = getDB();
    const checkId = `${habitId}:${date}`;
    const existing = state.habitChecks.find((c) => c.id === checkId);
    if (existing) {
      set({ habitChecks: state.habitChecks.filter((c) => c.id !== checkId) });
      await db.habitChecks.delete(checkId);
      return;
    }
    const check: HabitCheck = {
      id: checkId,
      habitId,
      date,
      createdAt: nowIso(),
    };
    set({ habitChecks: [...state.habitChecks, check] });
    await db.habitChecks.put(check);
  },

  // ------------------------------------------------------------ Daily log
  saveDailyLog: async (date, patch) => {
    const state = get();
    const db = getDB();
    const existing = state.dailyLogs.find((l) => l.date === date);
    const updated: DailyLog = {
      ...(existing ?? defaultDailyLog(date)),
      ...patch,
      date,
      updatedAt: nowIso(),
    };
    set({
      dailyLogs: [...state.dailyLogs.filter((l) => l.date !== date), updated],
    });
    await db.dailyLogs.put(updated);
    return updated;
  },

  addScratchpadItem: async (date, text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const log = findDailyLog(get().dailyLogs, date);
    const item = {
      id: uid(),
      text: trimmed,
      createdAt: nowIso(),
      triaged: false,
    };
    await get().saveDailyLog(date, { scratchpad: [...log.scratchpad, item] });
  },

  toggleScratchpadTriaged: async (date, itemId) => {
    const log = findDailyLog(get().dailyLogs, date);
    await get().saveDailyLog(date, {
      scratchpad: log.scratchpad.map((s) =>
        s.id === itemId ? { ...s, triaged: !s.triaged } : s,
      ),
    });
  },

  deleteScratchpadItem: async (date, itemId) => {
    const log = findDailyLog(get().dailyLogs, date);
    await get().saveDailyLog(date, {
      scratchpad: log.scratchpad.filter((s) => s.id !== itemId),
    });
  },

  promoteScratchpadItem: async (date, itemId) => {
    const log = findDailyLog(get().dailyLogs, date);
    const item = log.scratchpad.find((s) => s.id === itemId);
    if (!item) return;
    await get().addTask({ title: item.text, estimateMinutes: 15, tags: ["scratchpad"] });
    await get().toggleScratchpadTriaged(date, itemId);
  },

  // ---------------------------------------------------------------- Notes
  addNote: async (input = {}) => {
    const state = get();
    const now = nowIso();
    const note: Note = {
      id: uid(),
      title: input.title ?? "Untitled note",
      content: input.content ?? "",
      tags: input.tags ?? [],
      projectId: input.projectId ?? null,
      isDaily: input.isDaily ?? false,
      journalDate: input.journalDate ?? null,
      createdAt: now,
      updatedAt: now,
    };
    set({ notes: [...state.notes, note] });
    await getDB().notes.put(note);
    return note;
  },

  updateNote: async (id, patch) => {
    const state = get();
    const note = state.notes.find((n) => n.id === id);
    if (!note) return;
    const updated: Note = {
      ...note,
      ...patch,
      id: note.id,
      createdAt: note.createdAt,
      updatedAt: nowIso(),
    };
    set({ notes: state.notes.map((n) => (n.id === id ? updated : n)) });
    await getDB().notes.put(updated);
  },

  deleteNote: async (id) => {
    set({ notes: get().notes.filter((n) => n.id !== id) });
    await getDB().notes.delete(id);
  },

  ensureDailyNote: async (date) => {
    const state = get();
    const targetDate = date ?? toDateKey(new Date());
    const existing = state.notes.find((n) => n.isDaily && n.journalDate === targetDate);
    if (existing) return existing;
    const log = findDailyLog(state.dailyLogs, targetDate);
    const content = buildJournalHtml(targetDate, {
      tasks: state.tasks,
      sessions: state.sessions,
      dailyLog: log,
    });
    return get().addNote({
      title: journalTitle(targetDate),
      content,
      tags: ["journal"],
      isDaily: true,
      journalDate: targetDate,
    });
  },

  refreshDailyNote: async (date) => {
    const state = get();
    const targetDate = date ?? toDateKey(new Date());
    const existing = state.notes.find((n) => n.isDaily && n.journalDate === targetDate);
    if (!existing) {
      await get().ensureDailyNote(targetDate);
      return;
    }
    const log = findDailyLog(state.dailyLogs, targetDate);
    const content = buildJournalHtml(targetDate, {
      tasks: state.tasks,
      sessions: state.sessions,
      dailyLog: log,
    });
    await get().updateNote(existing.id, {
      title: journalTitle(targetDate),
      content,
    });
  },

  // ------------------------------------------------------------- Projects
  addProject: async (input) => {
    const state = get();
    const now = nowIso();
    const project: Project = {
      id: uid(),
      name: input.name.trim() || "New project",
      color: input.color,
      description: "",
      doc: "",
      createdAt: now,
      updatedAt: now,
    };
    set({ projects: [...state.projects, project] });
    await getDB().projects.put(project);
    return project;
  },

  updateProject: async (id, patch) => {
    const state = get();
    const project = state.projects.find((p) => p.id === id);
    if (!project) return;
    const updated: Project = {
      ...project,
      ...patch,
      id: project.id,
      createdAt: project.createdAt,
      updatedAt: nowIso(),
    };
    set({ projects: state.projects.map((p) => (p.id === id ? updated : p)) });
    await getDB().projects.put(updated);
  },

  deleteProject: async (id) => {
    const state = get();
    const db = getDB();
    const now = nowIso();
    const changedTasks: Task[] = [];
    const tasks = state.tasks.map((t) => {
      if (t.projectId !== id) return t;
      const updated = { ...t, projectId: null, updatedAt: now };
      changedTasks.push(updated);
      return updated;
    });
    const changedNotes: Note[] = [];
    const notes = state.notes.map((n) => {
      if (n.projectId !== id) return n;
      const updated = { ...n, projectId: null, updatedAt: now };
      changedNotes.push(updated);
      return updated;
    });
    set({
      projects: state.projects.filter((p) => p.id !== id),
      tasks,
      notes,
    });
    await db.projects.delete(id);
    if (changedTasks.length > 0) await db.tasks.bulkPut(changedTasks);
    if (changedNotes.length > 0) await db.notes.bulkPut(changedNotes);
  },

  // ------------------------------------------------------------- Settings
  updateSettings: async (patch) => {
    const state = get();
    const settings: Settings = { ...state.settings, ...patch };
    if (settings.slotMinutes !== 15 && settings.slotMinutes !== 30) {
      settings.slotMinutes = 15;
    }
    set({ settings });
    await getDB().settings.put({ key: "app", value: settings });
  },

  seedStarterData: async () => {
    const state = get();
    const today = toDateKey(new Date());
    if (state.tasks.length > 0 || state.habits.length > 0) {
      await get().updateSettings({ onboarded: true });
      return;
    }

    const now = new Date();
    const slot = state.settings.slotMinutes;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const dayStart = state.settings.dayStartMinutes;
    const dayEnd = state.settings.dayEndMinutes;
    let cursor = Math.max(
      dayStart,
      Math.ceil((nowMinutes + 5) / slot) * slot,
    );
    const place = (durationMinutes: number): number | null => {
      const start = Math.ceil(cursor / slot) * slot;
      if (start + durationMinutes > dayEnd) return null;
      cursor = start + durationMinutes + slot;
      return start;
    };

    const todayAt = (hours: number, minutes = 0): string => {
      const d = new Date(now);
      d.setHours(hours, minutes, 0, 0);
      return d.toISOString();
    };
    const firstDeadline =
      now.getHours() < 16 ? todayAt(17, 0) : addDaysIso(today, 1, 12, 0);

    const focusTask = await get().addTask({
      title: "Write a short project update",
      estimateMinutes: 45,
      priority: "P1",
      energy: "deep",
      tags: ["work"],
      deadline: firstDeadline,
      notes:
        "<p>Keep it short: what moved forward, what is blocked, and the next step.</p>",
    });
    const adminTask = await get().addTask({
      title: "Clear inbox and reply to key emails",
      estimateMinutes: 30,
      priority: "P2",
      energy: "medium",
      tags: ["admin"],
    });
    await get().addTask({
      title: "Read 10 pages of a book",
      estimateMinutes: 20,
      priority: "P3",
      energy: "low",
      tags: ["personal"],
    });

    const focusStart = place(45);
    if (focusStart !== null) {
      await get().scheduleTask(focusTask.id, today, focusStart);
    }
    const adminStart = place(30);
    if (adminStart !== null) {
      await get().scheduleTask(adminTask.id, today, adminStart);
    }

    await get().addHabit({
      name: "Drink 2L of water",
      color: "#34d399",
      schedule: [0, 1, 2, 3, 4, 5, 6],
    });
    await get().addHabit({
      name: "10-minute walk",
      color: "#60a5fa",
      schedule: [0, 1, 2, 3, 4, 5, 6],
    });

    await get().saveDailyLog(today, {
      topThree: [focusTask.id, adminTask.id],
    });
    await get().updateSettings({ onboarded: true, checklistDismissed: false });
  },

  // ---------------------------------------------------------------- Focus
  recordFocusSession: async (session, minutes) => {
    const state = get();
    const db = getDB();
    const now = nowIso();
    const task = state.tasks.find((t) => t.id === session.taskId);
    let updatedTask: Task | null = null;
    if (task && minutes > 0) {
      updatedTask = {
        ...task,
        actualMinutes: round1(task.actualMinutes + minutes),
        status: task.status === "todo" ? "in_progress" : task.status,
        updatedAt: now,
      };
    }
    set({
      sessions: [...state.sessions, session],
      tasks: updatedTask
        ? state.tasks.map((t) => (t.id === updatedTask!.id ? updatedTask! : t))
        : state.tasks,
    });
    await db.sessions.put(session);
    if (updatedTask) await db.tasks.put(updatedTask);
  },

  // --------------------------------------------------------------- Backup
  exportData: () => JSON.stringify(snapshotOf(get()), null, 2),

  importData: async (json) => {
    try {
      const parsed = JSON.parse(json) as {
        app?: unknown;
        data?: Record<string, unknown> | null;
      };
      if (
        !parsed ||
        typeof parsed !== "object" ||
        parsed.app !== "emanotes" ||
        !parsed.data ||
        typeof parsed.data !== "object"
      ) {
        return { ok: false, error: "This file is not an Emanotes backup." };
      }
      const d = parsed.data;
      const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
      const tasks = list<Task>(d.tasks);
      const blocks = list<TimeBlock>(d.blocks);
      const sessions = list<FocusSession>(d.sessions);
      const habits = list<Habit>(d.habits);
      const habitChecks = list<HabitCheck>(d.habitChecks);
      const dailyLogs = list<DailyLog>(d.dailyLogs);
      const notes = list<Note>(d.notes);
      const projects = list<Project>(d.projects);
      const storedSettings =
        d.settings && typeof d.settings === "object"
          ? (d.settings as Partial<Settings>)
          : {};
      const settings: Settings = { ...DEFAULT_SETTINGS, ...storedSettings };
      if (settings.slotMinutes !== 15 && settings.slotMinutes !== 30) {
        settings.slotMinutes = DEFAULT_SETTINGS.slotMinutes;
      }
      // Backups from older versions do not carry onboarding flags.
      if (
        storedSettings.onboarded === undefined &&
        (tasks.length > 0 || habits.length > 0 || notes.some((n) => !n.isDaily))
      ) {
        settings.onboarded = true;
        settings.checklistDismissed = true;
      }

      const db = getDB();
      await db.transaction(
        "rw",
        [
          db.tasks,
          db.blocks,
          db.sessions,
          db.habits,
          db.habitChecks,
          db.dailyLogs,
          db.notes,
          db.projects,
          db.settings,
        ],
        async () => {
          await Promise.all([
            db.tasks.clear(),
            db.blocks.clear(),
            db.sessions.clear(),
            db.habits.clear(),
            db.habitChecks.clear(),
            db.dailyLogs.clear(),
            db.notes.clear(),
            db.projects.clear(),
            db.settings.clear(),
          ]);
          await db.tasks.bulkPut(tasks);
          await db.blocks.bulkPut(blocks);
          await db.sessions.bulkPut(sessions);
          await db.habits.bulkPut(habits);
          await db.habitChecks.bulkPut(habitChecks);
          await db.dailyLogs.bulkPut(dailyLogs);
          await db.notes.bulkPut(notes);
          await db.projects.bulkPut(projects);
          await db.settings.put({ key: "app", value: settings });
        },
      );

      set({
        tasks,
        blocks,
        sessions,
        habits,
        habitChecks,
        dailyLogs,
        notes,
        projects,
        settings,
      });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Could not read the backup file.",
      };
    }
  },
}));

// ------------------------------------------------------------ Local saving
const MIRRORED_KEYS = [
  "tasks",
  "blocks",
  "sessions",
  "habits",
  "habitChecks",
  "dailyLogs",
  "notes",
  "projects",
  "settings",
] as const;

let mirrorTimer: ReturnType<typeof setTimeout> | null = null;
let mirrorBlocked = false;

function snapshotOf(state: AppState) {
  return {
    app: "emanotes",
    version: 1,
    exportedAt: nowIso(),
    data: {
      tasks: state.tasks,
      blocks: state.blocks,
      sessions: state.sessions,
      habits: state.habits,
      habitChecks: state.habitChecks,
      dailyLogs: state.dailyLogs,
      notes: state.notes,
      projects: state.projects,
      settings: state.settings,
    },
  };
}

/** Write the local safety copy now. Also called when the page is hidden. */
export function flushMirror(): void {
  if (typeof window === "undefined" || mirrorBlocked) return;
  if (mirrorTimer) {
    clearTimeout(mirrorTimer);
    mirrorTimer = null;
  }
  const state = useAppStore.getState();
  if (!state.hydrated) return;
  const savedAt = writeMirror(JSON.stringify(snapshotOf(state)));
  if (savedAt && state.savedAt !== savedAt) {
    useAppStore.setState({ savedAt });
  }
}

function scheduleMirrorWrite(): void {
  if (typeof window === "undefined" || mirrorBlocked) return;
  if (mirrorTimer) clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(() => {
    mirrorTimer = null;
    flushMirror();
  }, 400);
}

useAppStore.subscribe((state, prev) => {
  if (!state.hydrated || mirrorBlocked) return;
  const changed = MIRRORED_KEYS.some((key) => state[key] !== prev[key]);
  if (changed) scheduleMirrorWrite();
});
