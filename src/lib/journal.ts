import { format } from "date-fns";
import { dateKeyOf, formatLongDate, fromDateKey } from "./dates";
import type { DailyLog, FocusSession, Task } from "./types";
import { formatMinutes } from "./utils";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function journalTitle(date: string): string {
  return `Journal — ${format(fromDateKey(date), "MMM d, yyyy")}`;
}

const MODE_LABELS: Record<string, string> = {
  countdown: "Countdown",
  pomodoro: "Pomodoro",
  stopwatch: "Flowtime",
};

/** Build the HTML body of an auto-generated daily journal note. */
export function buildJournalHtml(
  date: string,
  input: { tasks: Task[]; sessions: FocusSession[]; dailyLog: DailyLog },
): string {
  const completed = input.tasks
    .filter((t) => t.status === "done" && dateKeyOf(t.completedAt) === date)
    .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
  const sessions = input.sessions
    .filter((s) => s.date === date)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const scratchpad = input.dailyLog.scratchpad;
  const reflection = input.dailyLog.reflection.trim();
  const log = input.dailyLog;

  const parts: string[] = [];
  parts.push(`<p><em>Daily journal for ${escapeHtml(formatLongDate(date))}.</em></p>`);

  parts.push("<h2>Completed tasks</h2>");
  if (completed.length > 0) {
    parts.push(
      `<ul>${completed
        .map((t) => {
          const minutes = formatMinutes(Math.round(t.actualMinutes));
          return `<li>${escapeHtml(t.title)} — ${minutes} actual / ${formatMinutes(t.estimateMinutes)} estimated</li>`;
        })
        .join("")}</ul>`,
    );
  } else {
    parts.push("<p><em>No tasks completed.</em></p>");
  }

  parts.push("<h2>Focus sessions</h2>");
  if (sessions.length > 0) {
    const total = sessions.reduce((sum, s) => sum + s.focusMinutes, 0);
    parts.push(
      `<ul>${sessions
        .map(
          (s) =>
            `<li>${escapeHtml(s.taskTitle)} — ${formatMinutes(Math.round(s.focusMinutes))} (${MODE_LABELS[s.mode] ?? s.mode}${s.completed ? "" : ", stopped early"})</li>`,
        )
        .join("")}</ul>`,
    );
    parts.push(`<p>Total focus: <strong>${formatMinutes(Math.round(total))}</strong></p>`);
  } else {
    parts.push("<p><em>No focus sessions logged.</em></p>");
  }

  parts.push("<h2>Scratchpad</h2>");
  if (scratchpad.length > 0) {
    parts.push(`<ul>${scratchpad.map((s) => `<li>${escapeHtml(s.text)}</li>`).join("")}</ul>`);
  } else {
    parts.push("<p><em>No distracting thoughts captured.</em></p>");
  }

  parts.push("<h2>Reflection</h2>");
  parts.push(
    reflection
      ? reflection
          .split(/\n{2,}/)
          .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
          .join("")
      : "<p><em>No reflection written yet.</em></p>",
  );

  if (log.actualHoursWorked !== null) {
    parts.push(`<p>Hours worked logged: <strong>${log.actualHoursWorked}</strong></p>`);
  }

  return parts.join("");
}
