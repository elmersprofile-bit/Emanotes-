"use client";

import { Clock3 } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { formatDateTime } from "@/lib/dates";
import { formatCountdown } from "@/lib/ui";
import { cn } from "@/lib/utils";

/**
 * Live deadline countdown. Turns amber within 24h and pulses red within 2h or
 * when overdue. Pass `atRisk` when remaining estimated work exceeds the time
 * left before the hard deadline.
 */
export function DeadlineBadge({
  deadline,
  atRisk = false,
  className,
}: {
  deadline: string | null;
  atRisk?: boolean;
  className?: string;
}) {
  const now = useNow(30000);
  if (!deadline) return null;
  const time = new Date(deadline).getTime();
  if (Number.isNaN(time)) return null;

  const diff = time - now.getTime();
  let toneClass: string;
  let text: string;

  if (diff < 0) {
    toneClass = "border-red-500/50 bg-red-500/15 text-red-300 animate-pulse";
    text = `Overdue · ${formatCountdown(diff)}`;
  } else if (diff <= 2 * 3600000) {
    toneClass = "border-red-500/40 bg-red-500/10 text-red-300 animate-pulse";
    text = `${formatCountdown(diff)} left`;
  } else if (diff <= 24 * 3600000) {
    toneClass = "border-amber-500/40 bg-amber-500/10 text-amber-300";
    text = `${formatCountdown(diff)} left`;
  } else {
    toneClass = "border-line bg-surface-2 text-muted";
    text = formatDateTime(deadline);
  }

  return (
    <span
      title={
        atRisk
          ? "At risk: remaining estimated work exceeds the time left before the deadline"
          : `Due ${formatDateTime(deadline)}`
      }
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        toneClass,
        className,
      )}
    >
      <Clock3 className="h-3 w-3" />
      {text}
      {atRisk ? (
        <span className="ml-0.5 rounded bg-black/40 px-1 text-[9px] font-bold uppercase tracking-wider text-amber-300">
          risk
        </span>
      ) : null}
    </span>
  );
}
