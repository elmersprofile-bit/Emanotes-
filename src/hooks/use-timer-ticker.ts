"use client";

import { useEffect } from "react";
import { useTimerStore } from "@/lib/timer-store";

/** Drives the focus timer engine (phase completion) while the app is open. */
export function useTimerTicker() {
  useEffect(() => {
    const id = setInterval(() => {
      void useTimerStore.getState().tick();
    }, 250);
    return () => clearInterval(id);
  }, []);
}
