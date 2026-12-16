import { DEFAULT_SETTINGS } from "./db";
import type {
  AccentId,
  DailyLog,
  EnergyLevel,
  FocusSession,
  Habit,
  HabitCheck,
  Note,
  Priority,
  Project,
  RecurrenceRule,
  ScratchpadItem,
  Settings,
  SubTask,
  Task,
  TaskStatus,
  TimeBlock,
  TimerMode,
} from "./types";

export interface BackupData {
  tasks: Task[];
  blocks: TimeBlock[];
  sessions: FocusSession[];
  habits: Habit[];
  habitChecks: HabitCheck[];
  dailyLogs: DailyLog[];
  notes: Note[];
  projects: Project[];
  settings: Settings;
}

export type BackupResult = { ok: true; data: BackupData } | { ok: false; error: string };

const PRIORITIES: Priority[] = ["P1", "P2", "P3", "P4"];
const ENERGIES: EnergyLevel[] = ["deep", "medium", "low"];
const STATUSES: TaskStatus[] = ["todo", "in_progress", "done"];
const MODES: TimerMode[] = ["countdown", "pomodoro", "stopwatch"];
const ACCENTS: AccentId[] = ["emerald", "sky", "violet", "amber", "rose"];
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const COLLECTIONS = [
  "tasks",
  "blocks",
  "sessions",
  "habits",
  "habitChecks",
  "dailyLogs",
  "notes",
  "projects",
] as const;

class BackupError extends Error {}

function fail(message: string): never {
  throw new BackupError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || value === "") return null;
  return Number.isNaN(new Date(value).getTime()) ? null : value;
}

function isoOr(value: unknown, fallback: string): string {
  return isoOrNull(value) ?? fallback;
}

function idOf(value: unknown, label: string, index: number): string {
  if (typeof value !== "string" || value.trim() === "") {
    fail(`${label} ${index + 1} is missing a valid id. The file may be damaged.`);
  }
  return value;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function dedupe<T>(items: T[], key: (item: T) => string): T[] {
  const map = new Map<string, T>();
  for (const item of items) map.set(key(item), item);
  return [...map.values()];
}

function parseSubtasks(value: unknown): SubTask[] {
  if (!Array.isArray(value)) return [];
  const out: SubTask[] = [];
  for (const raw of value) {
    if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "") continue;
    out.push({
      id: raw.id,
      title: text(raw.title, "Untitled subtask").trim() || "Untitled subtask",
      done: raw.done === true,
      parentId: typeof raw.parentId === "string" ? raw.parentId : null,
    });
  }
  return dedupe(out, (subtask) => subtask.id);
}

function parseRecurrence(value: unknown): RecurrenceRule | null {
  if (!isRecord(value)) return null;
  if (value.kind !== "daily" && value.kind !== "weekdays" && value.kind !== "everyNDays") {
    return null;
  }
  const time = value.timeOfDay;
  return {
    kind: value.kind,
    timeOfDay: typeof time === "string" && /^\d{1,2}:\d{2}$/.test(time) ? time : null,
    weekdays: Array.isArray(value.weekdays)
      ? value.weekdays.filter((d): d is number => typeof d === "number" && d >= 0 && d <= 6)
      : [],
    intervalDays: Math.max(1, Math.round(num(value.intervalDays, 1))),
  };
}

function parseTasks(value: unknown): Task[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "tasks" is not a list.');
  const now = new Date().toISOString();
  const tasks = value.map((raw, index) => {
    if (!isRecord(raw)) fail(`Task ${index + 1} is not valid.`);
    const createdAt = isoOr(raw.createdAt, now);
    const task: Task = {
      id: idOf(raw.id, "Task", index),
      title: text(raw.title, "Untitled task"),
      notes: text(raw.notes, ""),
      estimateMinutes: Math.max(1, Math.round(num(raw.estimateMinutes, 30))),
      actualMinutes: Math.max(0, num(raw.actualMinutes, 0)),
      deadline: isoOrNull(raw.deadline),
      priority: PRIORITIES.includes(raw.priority as Priority)
        ? (raw.priority as Priority)
        : "P3",
      energy: ENERGIES.includes(raw.energy as EnergyLevel)
        ? (raw.energy as EnergyLevel)
        : "medium",
      tags: stringList(raw.tags),
      projectId: typeof raw.projectId === "string" ? raw.projectId : null,
      subtasks: parseSubtasks(raw.subtasks),
      blockedBy: stringList(raw.blockedBy),
      recurrence: parseRecurrence(raw.recurrence),
      status: STATUSES.includes(raw.status as TaskStatus)
        ? (raw.status as TaskStatus)
        : "todo",
      completedAt: isoOrNull(raw.completedAt),
      completedOnTime: typeof raw.completedOnTime === "boolean" ? raw.completedOnTime : null,
      varianceMinutes:
        typeof raw.varianceMinutes === "number" && Number.isFinite(raw.varianceMinutes)
          ? raw.varianceMinutes
          : null,
      spawnedTaskId: typeof raw.spawnedTaskId === "string" ? raw.spawnedTaskId : null,
      createdAt,
      updatedAt: isoOr(raw.updatedAt, createdAt),
      order: num(raw.order, index),
    };
    return task;
  });
  return dedupe(tasks, (task) => task.id);
}

function parseBlocks(value: unknown, taskIds: Set<string>): TimeBlock[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "blocks" is not a list.');
  const now = new Date().toISOString();
  const blocks: TimeBlock[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    if (typeof raw.id !== "string" || raw.id === "") continue;
    if (typeof raw.taskId !== "string" || !taskIds.has(raw.taskId)) continue;
    if (typeof raw.date !== "string" || !DATE_KEY.test(raw.date)) continue;
    const start = Math.round(num(raw.startMinutes, -1));
    const duration = Math.round(num(raw.durationMinutes, 0));
    if (start < 0 || start >= 1440 || duration < 1) continue;
    blocks.push({
      id: raw.id,
      taskId: raw.taskId,
      date: raw.date,
      startMinutes: start,
      durationMinutes: Math.min(duration, 1440 - start),
      createdAt: isoOr(raw.createdAt, now),
    });
  }
  return dedupe(blocks, (block) => block.id);
}

function parseSessions(value: unknown): FocusSession[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "sessions" is not a list.');
  const now = new Date().toISOString();
  const sessions: FocusSession[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    if (typeof raw.id !== "string" || raw.id === "") continue;
    if (typeof raw.date !== "string" || !DATE_KEY.test(raw.date)) continue;
    sessions.push({
      id: raw.id,
      taskId: typeof raw.taskId === "string" ? raw.taskId : null,
      taskTitle: text(raw.taskTitle, "Focus session"),
      date: raw.date,
      mode: MODES.includes(raw.mode as TimerMode) ? (raw.mode as TimerMode) : "countdown",
      startedAt: isoOr(raw.startedAt, now),
      endedAt: isoOr(raw.endedAt, now),
      plannedMinutes: Math.max(0, num(raw.plannedMinutes, 0)),
      focusMinutes: Math.max(0, num(raw.focusMinutes, 0)),
      completed: raw.completed === true,
    });
  }
  return dedupe(sessions, (session) => session.id);
}

function parseHabits(value: unknown): Habit[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "habits" is not a list.');
  const now = new Date().toISOString();
  const habits: Habit[] = [];
  value.forEach((raw, index) => {
    if (!isRecord(raw)) fail(`Habit ${index + 1} is not valid.`);
    const schedule = Array.isArray(raw.schedule)
      ? Array.from(
          new Set(
            raw.schedule.filter(
              (d): d is number => typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6,
            ),
          ),
        ).sort((a, b) => a - b)
      : [];
    habits.push({
      id: idOf(raw.id, "Habit", index),
      name: text(raw.name, "").trim() || "New habit",
      color: text(raw.color, "#34d399"),
      schedule: schedule.length > 0 ? schedule : [0, 1, 2, 3, 4, 5, 6],
      createdAt: isoOr(raw.createdAt, now),
      archived: raw.archived === true,
    });
  });
  return dedupe(habits, (habit) => habit.id);
}

function parseHabitChecks(value: unknown, habitIds: Set<string>): HabitCheck[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "habitChecks" is not a list.');
  const now = new Date().toISOString();
  const checks: HabitCheck[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    if (typeof raw.habitId !== "string" || !habitIds.has(raw.habitId)) continue;
    if (typeof raw.date !== "string" || !DATE_KEY.test(raw.date)) continue;
    checks.push({
      id: `${raw.habitId}:${raw.date}`,
      habitId: raw.habitId,
      date: raw.date,
      createdAt: isoOr(raw.createdAt, now),
    });
  }
  return dedupe(checks, (check) => check.id);
}

function parseScratchpad(value: unknown): ScratchpadItem[] {
  if (!Array.isArray(value)) return [];
  const now = new Date().toISOString();
  const items: ScratchpadItem[] = [];
  for (const raw of value) {
    if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "") continue;
    const itemText = text(raw.text, "").trim();
    if (!itemText) continue;
    items.push({
      id: raw.id,
      text: itemText,
      createdAt: isoOr(raw.createdAt, now),
      triaged: raw.triaged === true,
    });
  }
  return dedupe(items, (item) => item.id);
}

function parseDailyLogs(value: unknown): DailyLog[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "dailyLogs" is not a list.');
  const logs: DailyLog[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    if (typeof raw.date !== "string" || !DATE_KEY.test(raw.date)) continue;
    logs.push({
      date: raw.date,
      completedTaskIds: stringList(raw.completedTaskIds),
      missedTaskIds: stringList(raw.missedTaskIds),
      topThree: stringList(raw.topThree).slice(0, 3),
      morningPlanDone: raw.morningPlanDone === true,
      eveningShutdownDone: raw.eveningShutdownDone === true,
      reflection: text(raw.reflection, ""),
      actualHoursWorked:
        typeof raw.actualHoursWorked === "number" && Number.isFinite(raw.actualHoursWorked)
          ? raw.actualHoursWorked
          : null,
      scratchpad: parseScratchpad(raw.scratchpad),
      updatedAt: text(raw.updatedAt, ""),
    });
  }
  return dedupe(logs, (log) => log.date);
}

function parseNotes(value: unknown): Note[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "notes" is not a list.');
  const now = new Date().toISOString();
  const notes: Note[] = [];
  value.forEach((raw, index) => {
    if (!isRecord(raw)) fail(`Note ${index + 1} is not valid.`);
    const createdAt = isoOr(raw.createdAt, now);
    notes.push({
      id: idOf(raw.id, "Note", index),
      title: text(raw.title, "Untitled note"),
      content: text(raw.content, ""),
      tags: stringList(raw.tags),
      projectId: typeof raw.projectId === "string" ? raw.projectId : null,
      isDaily: raw.isDaily === true,
      journalDate:
        typeof raw.journalDate === "string" && DATE_KEY.test(raw.journalDate)
          ? raw.journalDate
          : null,
      createdAt,
      updatedAt: isoOr(raw.updatedAt, createdAt),
    });
  });
  return dedupe(notes, (note) => note.id);
}

function parseProjects(value: unknown): Project[] {
  if (!Array.isArray(value)) fail('The backup is damaged: "projects" is not a list.');
  const now = new Date().toISOString();
  const projects: Project[] = [];
  value.forEach((raw, index) => {
    if (!isRecord(raw)) fail(`Project ${index + 1} is not valid.`);
    const createdAt = isoOr(raw.createdAt, now);
    projects.push({
      id: idOf(raw.id, "Project", index),
      name: text(raw.name, "").trim() || "New project",
      color: text(raw.color, "#34d399"),
      description: text(raw.description, ""),
      doc: text(raw.doc, ""),
      createdAt,
      updatedAt: isoOr(raw.updatedAt, createdAt),
    });
  });
  return dedupe(projects, (project) => project.id);
}

function parseSettings(raw: unknown, hasData: boolean): Settings {
  const r = isRecord(raw) ? raw : {};
  const int = (value: unknown, fallback: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(num(value, fallback))));
  const settings: Settings = {
    dayStartMinutes: int(r.dayStartMinutes, DEFAULT_SETTINGS.dayStartMinutes, 0, 1439),
    dayEndMinutes: int(r.dayEndMinutes, DEFAULT_SETTINGS.dayEndMinutes, 0, 1439),
    slotMinutes: r.slotMinutes === 30 ? 30 : 15,
    pomodoroWorkMinutes: int(r.pomodoroWorkMinutes, DEFAULT_SETTINGS.pomodoroWorkMinutes, 1, 180),
    pomodoroBreakMinutes: int(
      r.pomodoroBreakMinutes,
      DEFAULT_SETTINGS.pomodoroBreakMinutes,
      1,
      60,
    ),
    accent: ACCENTS.includes(r.accent as AccentId) ? (r.accent as AccentId) : "emerald",
    onboarded: typeof r.onboarded === "boolean" ? r.onboarded : false,
    checklistDismissed:
      typeof r.checklistDismissed === "boolean" ? r.checklistDismissed : false,
  };
  // Backups from older versions do not carry onboarding flags.
  if (r.onboarded === undefined && hasData) {
    settings.onboarded = true;
    settings.checklistDismissed = true;
  }
  if (settings.dayEndMinutes <= settings.dayStartMinutes) {
    settings.dayStartMinutes = DEFAULT_SETTINGS.dayStartMinutes;
    settings.dayEndMinutes = DEFAULT_SETTINGS.dayEndMinutes;
  }
  return settings;
}

/**
 * Parse and validate a backup file. Missing optional fields are repaired with
 * safe defaults so older backups work. Damage that cannot be repaired safely
 * (invalid JSON, wrong app, non-list collections, entries without an id)
 * returns an error and no data.
 */
export function parseBackup(json: string): BackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }
  if (!isRecord(parsed) || parsed.app !== "emanotes" || !isRecord(parsed.data)) {
    return { ok: false, error: "This file is not an Emanotes backup." };
  }
  const d = parsed.data;
  if (!COLLECTIONS.some((key) => key in d) && !("settings" in d)) {
    return { ok: false, error: "This backup file has no workspace data." };
  }

  try {
    const tasks = parseTasks(d.tasks ?? []);
    const projects = parseProjects(d.projects ?? []);
    const projectIds = new Set(projects.map((project) => project.id));
    const taskIds = new Set(tasks.map((task) => task.id));
    const cleanTasks = tasks.map((task) => ({
      ...task,
      projectId: task.projectId && projectIds.has(task.projectId) ? task.projectId : null,
      blockedBy: task.blockedBy.filter((id) => id !== task.id && taskIds.has(id)),
    }));
    const blocks = parseBlocks(d.blocks ?? [], taskIds);
    const sessions = parseSessions(d.sessions ?? []);
    const habits = parseHabits(d.habits ?? []);
    const habitChecks = parseHabitChecks(d.habitChecks ?? [], new Set(habits.map((h) => h.id)));
    const dailyLogs = parseDailyLogs(d.dailyLogs ?? []);
    const notes = parseNotes(d.notes ?? []).map((note) => ({
      ...note,
      projectId: note.projectId && projectIds.has(note.projectId) ? note.projectId : null,
    }));

    const hasData =
      cleanTasks.length > 0 ||
      habits.length > 0 ||
      projects.length > 0 ||
      notes.some((note) => !note.isDaily);
    const settings = parseSettings(d.settings, hasData);

    return {
      ok: true,
      data: {
        tasks: cleanTasks,
        blocks,
        sessions,
        habits,
        habitChecks,
        dailyLogs,
        notes,
        projects,
        settings,
      },
    };
  } catch (error) {
    if (error instanceof BackupError) return { ok: false, error: error.message };
    return { ok: false, error: "Could not read the backup file." };
  }
}
