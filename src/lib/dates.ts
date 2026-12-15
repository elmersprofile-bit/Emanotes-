import { format, isSameDay, parseISO, startOfDay, subDays } from "date-fns";

/** Local date key "YYYY-MM-DD". */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Local midnight for a date key. */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function addDaysKey(key: string, days: number): string {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

/** 0 = Sunday … 6 = Saturday for a date key. */
export function weekdayOf(key: string): number {
  return fromDateKey(key).getDay();
}

/** ISO timestamp → local date key, or null. */
export function dateKeyOf(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return toDateKey(date);
}

export function minutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "09:30" → 570. Invalid input → 0. */
export function hhmmToMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return 0;
  const h = Math.min(23, parseInt(match[1], 10));
  const m = Math.min(59, parseInt(match[2], 10));
  return h * 60 + m;
}

/** 570 → "9:30 AM". */
export function formatTimeOfDay(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "Today", "Yesterday", "Tomorrow", or "Mon, Dec 15". */
export function formatDayLabel(key: string, now: Date = new Date()): string {
  const today = toDateKey(now);
  if (key === today) return "Today";
  if (key === addDaysKey(today, -1)) return "Yesterday";
  if (key === addDaysKey(today, 1)) return "Tomorrow";
  const date = fromDateKey(key);
  const sameYear = date.getFullYear() === now.getFullYear();
  return format(date, sameYear ? "EEE, MMM d" : "EEE, MMM d, yyyy");
}

export function formatLongDate(key: string): string {
  return format(fromDateKey(key), "EEEE, MMMM d, yyyy");
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return format(date, "MMM d, h:mm a");
}

export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return format(date, "h:mm a");
}

/** Last `count` date keys ending today (oldest first). */
export function lastNDays(count: number, now: Date = new Date()): string[] {
  const keys: string[] = [];
  const base = startOfDay(now);
  for (let i = count - 1; i >= 0; i -= 1) {
    keys.push(toDateKey(subDays(base, i)));
  }
  return keys;
}

export function isoNow(): string {
  return new Date().toISOString();
}

/** Convert an ISO timestamp to a value for <input type="datetime-local">. */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

/** Convert a datetime-local value to an ISO timestamp (or null). */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function isSameDateKey(iso: string | null, key: string): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return isSameDay(date, fromDateKey(key));
}

/** Parse a date key safely (used for date-fns formatting). */
export function dateFromKey(key: string): Date {
  return parseISO(`${key}T00:00:00`);
}
