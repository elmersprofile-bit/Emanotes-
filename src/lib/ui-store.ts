import { create } from "zustand";
import { todayKey } from "./dates";
import type { ViewId, WikiKind } from "./types";

export type ToastTone = "default" | "success" | "warn";

export interface UiToast {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface UiState {
  view: ViewId;
  selectedDate: string;
  selectedTaskId: string | null;
  taskDrawerOpen: boolean;
  selectedNoteId: string | null;
  /** True when something asks to show a note in the editor (wiki link, command palette). */
  noteEditorRequest: boolean;
  projectFilter: string | null;
  commandOpen: boolean;
  morningOpen: boolean;
  eveningOpen: boolean;
  focusOpen: boolean;
  focusMinimized: boolean;
  settingsOpen: boolean;
  shortcutsOpen: boolean;
  toast: UiToast | null;

  setView: (view: ViewId) => void;
  setSelectedDate: (date: string) => void;
  openTask: (id: string) => void;
  closeTask: () => void;
  setSelectedNote: (id: string | null) => void;
  requestOpenNote: (id: string | null) => void;
  clearNoteEditorRequest: () => void;
  setProjectFilter: (id: string | null) => void;
  setCommandOpen: (open: boolean) => void;
  setMorningOpen: (open: boolean) => void;
  setEveningOpen: (open: boolean) => void;
  setFocusOpen: (open: boolean) => void;
  setFocusMinimized: (minimized: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  showToast: (message: string, tone?: ToastTone) => void;
  clearToast: () => void;
  navigateToWiki: (kind: WikiKind, id: string) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  view: "today",
  selectedDate: todayKey(),
  selectedTaskId: null,
  taskDrawerOpen: false,
  selectedNoteId: null,
  noteEditorRequest: false,
  projectFilter: null,
  commandOpen: false,
  morningOpen: false,
  eveningOpen: false,
  focusOpen: false,
  focusMinimized: false,
  settingsOpen: false,
  shortcutsOpen: false,
  toast: null,

  setView: (view) => set({ view }),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
  openTask: (id) => set({ selectedTaskId: id, taskDrawerOpen: true }),
  closeTask: () => set({ taskDrawerOpen: false }),
  setSelectedNote: (selectedNoteId) => set({ selectedNoteId }),
  requestOpenNote: (selectedNoteId) =>
    set({ selectedNoteId, noteEditorRequest: true }),
  clearNoteEditorRequest: () => set({ noteEditorRequest: false }),
  setProjectFilter: (projectFilter) => set({ projectFilter }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setMorningOpen: (morningOpen) => set({ morningOpen }),
  setEveningOpen: (eveningOpen) => set({ eveningOpen }),
  setFocusOpen: (focusOpen) => set({ focusOpen }),
  setFocusMinimized: (focusMinimized) => set({ focusMinimized }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  showToast: (message, tone = "default") =>
    set({ toast: { id: Date.now() + Math.random(), message, tone } }),
  clearToast: () => set({ toast: null }),
  navigateToWiki: (kind, id) => {
    if (kind === "task") {
      set({ selectedTaskId: id, taskDrawerOpen: true });
    } else if (kind === "note") {
      set({
        view: "notes",
        selectedNoteId: id,
        noteEditorRequest: true,
        taskDrawerOpen: false,
      });
    } else {
      set({ view: "tasks", projectFilter: id, taskDrawerOpen: false });
    }
  },
}));
