"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PlannerMenuItem {
  label: string;
  icon?: ReactNode;
  hint?: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  separatorBefore?: boolean;
}

interface PlannerMenuProps {
  items: PlannerMenuItem[];
  label: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  openUp?: boolean;
  /** Counter-scale the menu so it stays readable on a zoomed canvas. */
  menuScale?: number;
  children?: ReactNode;
}

/** Small popover menu used by planner tree nodes and timeline blocks. */
export function PlannerMenu({
  items,
  label,
  className,
  buttonClassName,
  menuClassName,
  openUp = false,
  menuScale,
  children,
}: PlannerMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        onPointerDown={(event) => event.stopPropagation()}
        className={cn(
          "tap-target relative grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-surface-3 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
          buttonClassName,
        )}
      >
        {children ?? <MoreHorizontal className="h-4 w-4" />}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={label}
          style={
            menuScale !== undefined && menuScale !== 1
              ? {
                  transform: `scale(${menuScale})`,
                  transformOrigin: openUp ? "bottom right" : "top right",
                }
              : undefined
          }
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          className={cn(
            "absolute right-0 z-50 w-52 rounded-xl border border-line-strong bg-surface p-1.5 text-left shadow-2xl shadow-black/60",
            menuScale === undefined && "content-anim",
            openUp ? "bottom-full mb-1" : "top-full mt-1",
            menuClassName,
          )}
        >
          {items.map((item) => (
            <div key={item.label}>
              {item.separatorBefore ? <div className="my-1 border-t border-line" /> : null}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  item.onSelect();
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition [@media(pointer:coarse)]:min-h-10 [@media(pointer:coarse)]:px-3 disabled:pointer-events-none disabled:opacity-40",
                  item.danger
                    ? "text-red-300 hover:bg-red-500/10"
                    : "text-fg hover:bg-surface-2",
                )}
              >
                {item.icon ? (
                  <span
                    className={cn(
                      "grid h-3.5 w-3.5 shrink-0 place-items-center",
                      item.danger ? "text-red-300" : "text-muted",
                    )}
                  >
                    {item.icon}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.hint ? (
                  <span className="shrink-0 text-[10px] tabular-nums text-muted">{item.hint}</span>
                ) : null}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
