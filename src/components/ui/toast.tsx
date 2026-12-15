"use client";

import { useEffect } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

export function Toast() {
  const toast = useUiStore((s) => s.toast);
  const clearToast = useUiStore((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => {
      if (useUiStore.getState().toast?.id === toast.id) clearToast();
    }, 4500);
    return () => clearTimeout(id);
  }, [toast, clearToast]);

  if (!toast) return null;

  const toneClass =
    toast.tone === "success"
      ? "border-emerald-500/40 bg-emerald-950/90 text-emerald-100"
      : toast.tone === "warn"
        ? "border-amber-500/40 bg-amber-950/90 text-amber-100"
        : "border-line-strong bg-surface-2/95 text-fg";

  const Icon =
    toast.tone === "success" ? CheckCircle2 : toast.tone === "warn" ? AlertTriangle : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-[max(0.75rem,env(safe-area-inset-top))] z-[120] w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 lg:bottom-6 lg:top-auto"
    >
      <div
        className={cn(
          "content-anim pointer-events-auto flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm shadow-2xl shadow-black/50 backdrop-blur",
          toneClass,
        )}
      >
        <Icon className="h-4 w-4 shrink-0 opacity-80" />
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
