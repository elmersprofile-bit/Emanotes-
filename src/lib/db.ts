import Dexie, { type Table } from "dexie";
import type {
  DailyLog,
  FocusSession,
  Habit,
  HabitCheck,
  Note,
  Project,
  Settings,
  Task,
  TimeBlock,
} from "./types";

export interface SettingsRow {
  key: string;
  value: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  dayStartMinutes: 6 * 60,
  dayEndMinutes: 23 * 60,
  slotMinutes: 15,
  pomodoroWorkMinutes: 50,
  pomodoroBreakMinutes: 10,
  accent: "emerald",
  onboarded: false,
  checklistDismissed: false,
};

class EmanotesDB extends Dexie {
  tasks!: Table<Task, string>;
  blocks!: Table<TimeBlock, string>;
  sessions!: Table<FocusSession, string>;
  habits!: Table<Habit, string>;
  habitChecks!: Table<HabitCheck, string>;
  dailyLogs!: Table<DailyLog, string>;
  notes!: Table<Note, string>;
  projects!: Table<Project, string>;
  settings!: Table<SettingsRow, string>;

  constructor() {
    super("emanotes-db");
    this.version(1).stores({
      tasks: "id, status, deadline, projectId, updatedAt",
      blocks: "id, taskId, date",
      sessions: "id, taskId, date",
      habits: "id",
      habitChecks: "id, habitId, date",
      dailyLogs: "date",
      notes: "id, updatedAt, isDaily",
      projects: "id",
      settings: "key",
    });
  }
}

let instance: EmanotesDB | null = null;

/** Lazy Dexie instance. Only call from the browser (never during SSR). */
export function getDB(): EmanotesDB {
  if (typeof window === "undefined") {
    throw new Error("IndexedDB is only available in the browser.");
  }
  if (!instance) instance = new EmanotesDB();
  return instance;
}

export type { EmanotesDB };
