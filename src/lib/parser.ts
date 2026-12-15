import type { EnergyLevel, ParsedTaskDraft, Priority } from "./types";

const WEEKDAY_ALIASES: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  weds: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

function parseTimeToken(
  hourStr: string,
  minStr: string | undefined,
  meridiem: string | undefined,
): number | null {
  let h = parseInt(hourStr, 10);
  const m = minStr ? parseInt(minStr, 10) : 0;
  if (Number.isNaN(h) || Number.isNaN(m) || m < 0 || m > 59) return null;
  if (meridiem) {
    const p = meridiem.toLowerCase();
    if (h < 1 || h > 12) return null;
    if (p === "pm" && h !== 12) h += 12;
    if (p === "am" && h === 12) h = 0;
  } else if (h > 23) {
    return null;
  }
  return h * 60 + m;
}

function readTimeAfter(segment: string): { minutes: number | null; length: number } {
  let m = /^\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(segment);
  if (m) return { minutes: parseTimeToken(m[1], m[2], m[3]), length: m[0].length };
  m = /^\s+at\s+(\d{1,2})(?::(\d{2}))?\b/i.exec(segment);
  if (m) return { minutes: parseTimeToken(m[1], m[2], undefined), length: m[0].length };
  m = /^\s+(\d{1,2}):(\d{2})\b/.exec(segment);
  if (m) return { minutes: parseTimeToken(m[1], m[2], undefined), length: m[0].length };
  return { minutes: null, length: 0 };
}

function joinText(before: string, after: string): string {
  return `${before} ${after}`.replace(/\s+/g, " ").trim();
}

/** Extract a "due …" phrase. Supports: due today, due tomorrow, due friday,
 *  due next monday, due 2026-12-20, due 12/20, due 5pm, due tomorrow 5pm, due 2026-12-20 14:30. */
function parseDue(text: string, now: Date): { deadline: string | null; rest: string } {
  const prefix = /\bdue\s+/i.exec(text);
  if (!prefix) return { deadline: null, rest: text };

  const before = text.slice(0, prefix.index);
  const after = text.slice(prefix.index + prefix[0].length);
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // "due 5pm" / "due 17:30" → today at that time.
  let timeOnly = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(after);
  if (timeOnly) {
    const mins = parseTimeToken(timeOnly[1], timeOnly[2], timeOnly[3]);
    if (mins !== null) {
      const d = new Date(base);
      d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
      return {
        deadline: d.toISOString(),
        rest: joinText(before, after.slice(timeOnly[0].length)),
      };
    }
  }
  timeOnly = /^(\d{1,2}):(\d{2})\b/.exec(after);
  if (timeOnly) {
    const mins = parseTimeToken(timeOnly[1], timeOnly[2], undefined);
    if (mins !== null) {
      const d = new Date(base);
      d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
      return {
        deadline: d.toISOString(),
        rest: joinText(before, after.slice(timeOnly[0].length)),
      };
    }
  }

  let daysAhead: number | null = null;
  let absolute: Date | null = null;
  let tokenLength = 0;
  let weekdayToken = false;

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(after);
  const slash = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(after);

  if (iso) {
    absolute = new Date(
      parseInt(iso[1], 10),
      parseInt(iso[2], 10) - 1,
      parseInt(iso[3], 10),
    );
    tokenLength = iso[0].length;
  } else if (slash) {
    const month = parseInt(slash[1], 10) - 1;
    const day = parseInt(slash[2], 10);
    let year = slash[3] ? parseInt(slash[3], 10) : base.getFullYear();
    if (year < 100) year += 2000;
    const candidate = new Date(year, month, day);
    if (!slash[3] && candidate.getTime() < base.getTime()) {
      candidate.setFullYear(year + 1);
    }
    absolute = candidate;
    tokenLength = slash[0].length;
  } else {
    const word = /^([a-zA-Z]+)/.exec(after);
    if (word) {
      const w = word[1].toLowerCase();
      if (w === "today") {
        daysAhead = 0;
        tokenLength = word[0].length;
      } else if (w === "tomorrow") {
        daysAhead = 1;
        tokenLength = word[0].length;
      } else if (w === "next") {
        const nextWord = /^next\s+([a-zA-Z]+)/i.exec(after);
        if (nextWord && nextWord[1].toLowerCase() in WEEKDAY_ALIASES) {
          const target = WEEKDAY_ALIASES[nextWord[1].toLowerCase()];
          daysAhead = (target - base.getDay() + 7) % 7;
          if (daysAhead === 0) daysAhead = 7;
          tokenLength = nextWord[0].length;
          weekdayToken = true;
        }
      } else if (w in WEEKDAY_ALIASES) {
        const target = WEEKDAY_ALIASES[w];
        daysAhead = (target - base.getDay() + 7) % 7;
        tokenLength = word[0].length;
        weekdayToken = true;
      }
    }
  }

  if (absolute === null && daysAhead === null) {
    return { deadline: null, rest: text };
  }

  const remaining = after.slice(tokenLength);
  const { minutes, length } = readTimeAfter(remaining);
  const explicitTime = minutes !== null;

  if (weekdayToken && daysAhead !== null && explicitTime && daysAhead === 0 && minutes <= nowMinutes) {
    // The weekday is today but the time already passed → next week.
    daysAhead = 7;
  }

  const target = absolute ? new Date(absolute) : new Date(base);
  if (daysAhead !== null) target.setDate(target.getDate() + daysAhead);

  const finalMinutes = explicitTime ? (minutes as number) : 23 * 60 + 59;
  target.setHours(Math.floor(finalMinutes / 60), finalMinutes % 60, 0, 0);

  return {
    deadline: target.toISOString(),
    rest: joinText(before, remaining.slice(length)),
  };
}

/**
 * Parse quick-capture text such as:
 *   "Write report !p1 #work 90m due tomorrow 5pm"
 * into task fields. Unrecognised text becomes the title.
 */
export function parseNaturalTask(input: string, now: Date = new Date()): ParsedTaskDraft {
  let text = input;

  let priority: Priority = "P3";
  const pri = /(?:^|\s)!p([1-4])\b/i.exec(text);
  if (pri) {
    priority = `P${pri[1]}` as Priority;
    text = text.replace(pri[0], " ");
  }

  const tags: string[] = [];
  text = text.replace(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu, (_match, tag: string) => {
    const cleaned = tag.replace(/^-+|-+$/g, "");
    if (cleaned && !tags.includes(cleaned)) tags.push(cleaned);
    return " ";
  });

  let energy: EnergyLevel | null = null;
  const en = /(?:^|\s)~(deep|high|medium|low|admin)\b/i.exec(text);
  if (en) {
    const value = en[1].toLowerCase();
    energy =
      value === "deep" || value === "high"
        ? "deep"
        : value === "low" || value === "admin"
          ? "low"
          : "medium";
    text = text.replace(en[0], " ");
  }

  const due = parseDue(text, now);
  const deadline = due.deadline;
  text = due.rest;

  let estimateMinutes: number | null = null;
  const dur =
    /\b(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?(?:\s*(\d+)\s*m(?:in(?:utes?)?s?)?)?|(\d+(?:\.\d+)?)\s*m(?:in(?:utes?)?s?)?)\b/i.exec(
      text,
    );
  if (dur) {
    let mins = 0;
    if (dur[1] !== undefined) {
      mins = parseFloat(dur[1]) * 60 + (dur[2] ? parseInt(dur[2], 10) : 0);
    } else if (dur[3] !== undefined) {
      mins = parseFloat(dur[3]);
    }
    if (mins > 0) {
      estimateMinutes = Math.round(mins);
      text = text.replace(dur[0], " ");
    }
  }

  const title = text.replace(/\s+/g, " ").trim();

  return {
    title: title || "Untitled task",
    priority,
    tags,
    estimateMinutes,
    deadline,
    energy,
  };
}

export { parseTimeToken };
