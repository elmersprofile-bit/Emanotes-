// Small localStorage safety copy of the latest workspace snapshot.
// IndexedDB is the source of truth; this copy restores the work if the
// browser drops the database (for example after clearing site data for
// IndexedDB only, or in a rare Safari eviction).

const MIRROR_KEY = "emanotes-local-save-v1";

export interface LocalMirror {
  savedAt: string;
  /** Serialized JSON backup (same format as the export file). */
  backup: string;
}

export function readMirror(): LocalMirror | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalMirror> | null;
    if (
      !parsed ||
      typeof parsed.backup !== "string" ||
      typeof parsed.savedAt !== "string" ||
      !parsed.backup
    ) {
      return null;
    }
    return { savedAt: parsed.savedAt, backup: parsed.backup };
  } catch {
    return null;
  }
}

/** Save the snapshot. Returns the saved timestamp, or null when storage fails. */
export function writeMirror(backup: string): string | null {
  if (typeof window === "undefined") return null;
  const savedAt = new Date().toISOString();
  try {
    window.localStorage.setItem(MIRROR_KEY, JSON.stringify({ savedAt, backup }));
    return savedAt;
  } catch {
    // Quota reached or storage blocked: IndexedDB still holds the data.
    return null;
  }
}

/** Backup payload check used before restoring a mirror. */
export function mirrorHasWork(backup: string): boolean {
  try {
    const parsed = JSON.parse(backup) as { app?: unknown; data?: Record<string, unknown> };
    if (!parsed || parsed.app !== "emanotes" || !parsed.data) return false;
    const d = parsed.data;
    const count = (value: unknown) => (Array.isArray(value) ? value.length : 0);
    const notes = Array.isArray(d.notes) ? (d.notes as Array<{ isDaily?: boolean }>) : [];
    return (
      count(d.tasks) > 0 ||
      count(d.blocks) > 0 ||
      count(d.habits) > 0 ||
      count(d.projects) > 0 ||
      count(d.sessions) > 0 ||
      count(d.habitChecks) > 0 ||
      notes.some((note) => !note?.isDaily)
    );
  } catch {
    return false;
  }
}
