"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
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
  /**
   * Render the menu in a fixed layer at the page root so narrow columns and
   * scroll containers cannot clip it off screen.
   */
  portal?: boolean;
  children?: ReactNode;
}

export function PlannerMenu({
  items,
  label,
  className,
  buttonClassName,
  menuClassName,
  openUp = false,
  menuScale,
  portal = false,
  children,
}: PlannerMenuProps) {
  const [open, setOpen] = useState(false);
  const [portalStyle, setPortalStyle] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const openPortalMenu = () => {
    const button = buttonRef.current;
    if (!button || typeof window === "undefined") return;
    const rect = button.getBoundingClientRect();
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    const width = Math.min(208, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    const rowHeight = coarse ? 40 : 34;
    const estimated =
      items.reduce(
        (sum, item) => sum + rowHeight + (item.separatorBefore ? 9 : 0),
        12,
      ) + 4;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;

    if (spaceBelow >= Math.min(estimated, 200) || spaceBelow >= spaceAbove) {
      const top = Math.min(rect.bottom + 4, Math.max(8, window.innerHeight - 140));
      setPortalStyle({
        position: "fixed",
        left,
        top,
        width,
        maxHeight: Math.max(120, window.innerHeight - top - 8),
      });
    } else {
      // Anchor to the bottom edge so the menu does not need an exact height.
      const bottom = Math.max(8, window.innerHeight - rect.top + 4);
      setPortalStyle({
        position: "fixed",
        left,
        bottom,
        width,
        maxHeight: Math.max(120, rect.top - 12),
      });
    }
  };

  const handleToggle = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }
    if (portal) openPortalMenu();
    setOpen(true);
  };

  const floating = open ? (
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      style={
        portal
          ? (portalStyle ?? undefined)
          : menuScale !== undefined && menuScale !== 1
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
        portal && "fixed right-auto z-[80] overflow-y-auto scroll-thin",
        menuScale === undefined && "content-anim",
        !portal && (openUp ? "bottom-full mb-1" : "top-full mt-1"),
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
              "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition focus-visible:bg-surface-2 focus-visible:outline-none [@media(pointer:coarse)]:min-h-10 [@media(pointer:coarse)]:px-3 disabled:pointer-events-none disabled:opacity-40",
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
  ) : null;

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={handleToggle}
        onPointerDown={(event) => event.stopPropagation()}
        className={cn(
          "tap-target relative grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-surface-3 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
          buttonClassName,
        )}
      >
        {children ?? <MoreHorizontal className="h-4 w-4" />}
      </button>
      {portal ? (
        open && portalStyle && typeof document !== "undefined"
          ? createPortal(floating, document.body)
          : null
      ) : (
        floating
      )}
    </div>
  );
}
