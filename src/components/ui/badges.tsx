import type { EnergyLevel, Priority } from "@/lib/types";
import { ENERGY_META, PRIORITY_META } from "@/lib/ui";
import { cn } from "@/lib/utils";

export function PriorityBadge({
  priority,
  className,
}: {
  priority: Priority;
  className?: string;
}) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        meta.badge,
        className,
      )}
    >
      {meta.short}
    </span>
  );
}

export function EnergyBadge({
  energy,
  compact = false,
  className,
}: {
  energy: EnergyLevel;
  compact?: boolean;
  className?: string;
}) {
  const meta = ENERGY_META[energy];
  return (
    <span
      title={meta.label}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        meta.badge,
        className,
      )}
    >
      {compact ? meta.short : meta.label}
    </span>
  );
}

export function TagChip({
  tag,
  className,
}: {
  tag: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-surface-3 px-2 py-0.5 text-[11px] text-muted",
        className,
      )}
    >
      #{tag}
    </span>
  );
}
