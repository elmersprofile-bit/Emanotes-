"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  CalendarOff,
  CalendarPlus,
  Check,
  ChevronRight,
  ExternalLink,
  Inbox,
  Maximize2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Workflow,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { PlannerMenu, type PlannerMenuItem } from "./planner-menu";
import { formatDayLabel, formatLongDate, formatTimeOfDay, todayKey } from "@/lib/dates";
import { scheduleTaskAtNextSlot, startFocus } from "@/lib/focus-actions";
import { parseNaturalTask } from "@/lib/parser";
import { getBlockingTasks } from "@/lib/selectors";
import { useAppStore } from "@/lib/store";
import type { Project, SubTask, Task, TimeBlock } from "@/lib/types";
import { PRIORITY_META } from "@/lib/ui";
import { useUiStore } from "@/lib/ui-store";
import { clamp, cn, formatMinutes, uid } from "@/lib/utils";

const OFFSETS_KEY = "emanotes-flow-offsets-v1";
const ROOT_KEY = "__root__";
const ROOT_W = 212;
const ROOT_H = 60;
const GROUP_W = 204;
const GROUP_H = 56;
const TASK_W = 236;
const TASK_H = 86;
const SUB_W = 216;
const SUB_H = 44;
const COL_GAP = 76;
const SUB_COL_GAP = 60;
const ROW_GAP = 12;
const PAD = 32;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 1.4;

type FlowKind = "root" | "group" | "task" | "sub";

interface FlowNode {
  key: string;
  kind: FlowKind;
  depth: number;
  x: number;
  y: number;
  w: number;
  h: number;
  projectId?: string | null;
  taskId?: string;
  subtaskId?: string;
  hasChildren: boolean;
  childCount: number;
  collapsed: boolean;
}

interface FlowEdge {
  from: string;
  to: string;
}

interface FlowLayout {
  nodes: FlowNode[];
  edges: FlowEdge[];
  width: number;
  height: number;
}

interface Offset {
  dx: number;
  dy: number;
}

interface NodeDragState {
  key: string;
  pointerId: number;
  startX: number;
  startY: number;
  baseDx: number;
  baseDy: number;
  moved: boolean;
  zoom: number;
}

interface PanState {
  pointerId: number;
  startX: number;
  startY: number;
  left: number;
  top: number;
}

interface PinchState {
  idA: number;
  idB: number;
  startDist: number;
  startZoom: number;
  contentX: number;
  contentY: number;
}

interface ZoomAnchor {
  contentX: number;
  contentY: number;
  offsetX: number;
  offsetY: number;
}

interface FlowEditing {
  taskId: string;
  subtaskId?: string;
  isNew?: boolean;
}

function kindOf(key: string): FlowKind {
  if (key === ROOT_KEY) return "root";
  if (key.startsWith("group:")) return "group";
  if (key.startsWith("task:")) return "task";
  return "sub";
}

function dimsOf(key: string): { w: number; h: number } {
  const kind = kindOf(key);
  if (kind === "root") return { w: ROOT_W, h: ROOT_H };
  if (kind === "group") return { w: GROUP_W, h: GROUP_H };
  if (kind === "task") return { w: TASK_W, h: TASK_H };
  return { w: SUB_W, h: SUB_H };
}

function xForDepth(depth: number): number {
  if (depth <= 0) return PAD;
  let x = PAD + ROOT_W + COL_GAP;
  if (depth === 1) return x;
  x += GROUP_W + COL_GAP;
  if (depth === 2) return x;
  x += TASK_W + COL_GAP;
  if (depth === 3) return x;
  return x + (depth - 3) * (SUB_W + SUB_COL_GAP);
}

/** Lay out projects, tasks and subtasks as a left-to-right tree of cards. */
function buildLayout(
  openTasks: Task[],
  projects: Project[],
  collapsed: Set<string>,
): FlowLayout {
  const sortedTasks = [...openTasks].sort(
    (a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt),
  );
  const sortedProjects = [...projects].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const knownProjects = new Set(projects.map((p) => p.id));
  const tasksByProject = new Map<string, Task[]>();
  const inbox: Task[] = [];
  for (const task of sortedTasks) {
    if (task.projectId && knownProjects.has(task.projectId)) {
      const list = tasksByProject.get(task.projectId) ?? [];
      list.push(task);
      tasksByProject.set(task.projectId, list);
    } else {
      inbox.push(task);
    }
  }

  const groups: { key: string; taskIds: string[] }[] = [
    ...sortedProjects.map((project) => ({
      key: `group:${project.id}`,
      taskIds: (tasksByProject.get(project.id) ?? []).map((t) => t.id),
    })),
    ...(inbox.length > 0
      ? [{ key: "group:inbox", taskIds: inbox.map((t) => t.id) }]
      : []),
  ];

  const subtaskOwner = new Map<string, string>();
  for (const task of sortedTasks) {
    for (const sub of task.subtasks) subtaskOwner.set(sub.id, task.id);
  }

  const allChildren = new Map<string, string[]>();
  const visibleChildren = new Map<string, string[]>();
  const link = (parent: string, child: string) => {
    const all = allChildren.get(parent) ?? [];
    all.push(child);
    allChildren.set(parent, all);
    if (!collapsed.has(parent)) {
      const visible = visibleChildren.get(parent) ?? [];
      visible.push(child);
      visibleChildren.set(parent, visible);
    }
  };

  for (const group of groups) link(ROOT_KEY, group.key);
  for (const group of groups) {
    for (const taskId of group.taskIds) link(group.key, `task:${taskId}`);
  }
  for (const task of sortedTasks) {
    const taskKey = `task:${task.id}`;
    const knownSubs = new Set(task.subtasks.map((s) => s.id));
    const roots = task.subtasks.filter(
      (s) => s.parentId === null || !knownSubs.has(s.parentId),
    );
    for (const root of roots) link(taskKey, `sub:${root.id}`);
    for (const sub of task.subtasks) {
      for (const child of task.subtasks) {
        if (child.parentId === sub.id) link(`sub:${sub.id}`, `sub:${child.id}`);
      }
    }
  }

  const heights = new Map<string, number>();
  const heightOf = (key: string): number => {
    const cached = heights.get(key);
    if (cached !== undefined) return cached;
    const own = dimsOf(key).h;
    const kids = visibleChildren.get(key) ?? [];
    let total = own;
    if (kids.length > 0) {
      const kidsTotal = kids.reduce(
        (sum, kid, index) => sum + heightOf(kid) + (index > 0 ? ROW_GAP : 0),
        0,
      );
      total = Math.max(own, kidsTotal);
    }
    heights.set(key, total);
    return total;
  };

  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  let maxX = 0;
  let maxBottom = 0;

  const place = (key: string, depth: number, top: number, parentKey: string | null) => {
    const kind = kindOf(key);
    const { w, h } = dimsOf(key);
    const total = heightOf(key);
    const kids = visibleChildren.get(key) ?? [];
    const x = xForDepth(depth);
    const y = top + total / 2 - h / 2;
    const all = allChildren.get(key) ?? [];
    const node: FlowNode = {
      key,
      kind,
      depth,
      x,
      y,
      w,
      h,
      hasChildren: all.length > 0,
      childCount: all.length,
      collapsed: collapsed.has(key),
    };
    if (kind === "group") {
      node.projectId = key === "group:inbox" ? null : key.slice("group:".length);
    } else if (kind === "task") {
      node.taskId = key.slice("task:".length);
    } else if (kind === "sub") {
      node.subtaskId = key.slice("sub:".length);
      node.taskId = subtaskOwner.get(node.subtaskId);
    }
    nodes.push(node);
    if (parentKey) edges.push({ from: parentKey, to: key });
    maxX = Math.max(maxX, x + w);
    maxBottom = Math.max(maxBottom, y + h);
    if (kids.length > 0) {
      const kidsTotal = kids.reduce(
        (sum, kid, index) => sum + heightOf(kid) + (index > 0 ? ROW_GAP : 0),
        0,
      );
      let cursor = top + (total - kidsTotal) / 2;
      for (const kid of kids) {
        place(kid, depth + 1, cursor, key);
        cursor += heightOf(kid) + ROW_GAP;
      }
    }
  };

  place(ROOT_KEY, 0, PAD, null);
  return {
    nodes,
    edges,
    width: Math.max(maxX + PAD, 320),
    height: Math.max(maxBottom + PAD, 240),
  };
}

function readOffsets(): Record<string, Offset> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OFFSETS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    return parsed && typeof parsed === "object" ? (parsed as Record<string, Offset>) : {};
  } catch {
    return {};
  }
}

function persistOffsets(offsets: Record<string, Offset>) {
  try {
    if (Object.keys(offsets).length === 0) window.localStorage.removeItem(OFFSETS_KEY);
    else window.localStorage.setItem(OFFSETS_KEY, JSON.stringify(offsets));
  } catch {
    // Positions still work for this session if storage is unavailable.
  }
}

function FlowTitleInput({
  value,
  onChange,
  onCommit,
  onCancel,
  label,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  onCancel: () => void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const doneRef = useRef(false);
  return (
    <input
      autoFocus
      value={value}
      aria-label={label}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={() => {
        if (doneRef.current) return;
        doneRef.current = true;
        onCommit();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          if (doneRef.current) return;
          doneRef.current = true;
          onCommit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          if (doneRef.current) return;
          doneRef.current = true;
          onCancel();
        }
      }}
      className={cn(
        "min-w-0 flex-1 rounded-md border border-accent/60 bg-surface-2 px-1.5 py-1 text-xs font-medium text-fg outline-none placeholder:text-muted",
        className,
      )}
    />
  );
}

/** Full-canvas flowchart of the plan: day root → projects → tasks → subtasks. */
export function PlanFlow({ date, now }: { date: string; now: Date }) {
  const tasks = useAppStore((s) => s.tasks);
  const blocks = useAppStore((s) => s.blocks);
  const projects = useAppStore((s) => s.projects);
  const updateTask = useAppStore((s) => s.updateTask);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const toggleSubtask = useAppStore((s) => s.toggleSubtask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const deleteSubtask = useAppStore((s) => s.deleteSubtask);
  const unscheduleTask = useAppStore((s) => s.unscheduleTask);
  const openTask = useUiStore((s) => s.openTask);
  const showToast = useUiStore((s) => s.showToast);

  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [offsets, setOffsets] = useState<Record<string, Offset>>(() => readOffsets());
  const offsetsRef = useRef(offsets);
  const [zoom, setZoom] = useState(1);
  const [quick, setQuick] = useState("");
  const [editing, setEditing] = useState<FlowEditing | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const fittedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const zoomRef = useRef(1);
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null);
  const dragRef = useRef<NodeDragState | null>(null);
  const panRef = useRef<PanState | null>(null);
  const pinchRef = useRef<PinchState | null>(null);
  const pointsRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const openTasks = useMemo(
    () => tasks.filter((t) => t.status !== "done"),
    [tasks],
  );
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const blockByTask = useMemo(
    () => new Map<string, TimeBlock>(blocks.map((b) => [b.taskId, b])),
    [blocks],
  );
  const layout = useMemo(
    () => buildLayout(openTasks, projects, collapsed),
    [openTasks, projects, collapsed],
  );
  const nodes = useMemo(
    () =>
      layout.nodes.map((node) => {
        const offset = offsets[node.key];
        return offset && (offset.dx !== 0 || offset.dy !== 0)
          ? { ...node, x: node.x + offset.dx, y: node.y + offset.dy }
          : node;
      }),
    [layout, offsets],
  );
  const nodeByKey = useMemo(() => new Map(nodes.map((n) => [n.key, n])), [nodes]);
  const edges = useMemo(
    () =>
      layout.edges
        .map((edge) => {
          const parent = nodeByKey.get(edge.from);
          const child = nodeByKey.get(edge.to);
          if (!parent || !child) return null;
          const sx = parent.x + parent.w;
          const sy = parent.y + parent.h / 2;
          const ex = child.x;
          const ey = child.y + child.h / 2;
          const bend = Math.max(36, Math.abs(ex - sx) * 0.45);
          return {
            key: `${edge.from}->${edge.to}`,
            d: `M ${sx} ${sy} C ${sx + bend} ${sy}, ${ex - bend} ${ey}, ${ex} ${ey}`,
          };
        })
        .filter((edge): edge is { key: string; d: string } => edge !== null),
    [layout.edges, nodeByKey],
  );

  const isEmpty = layout.edges.length === 0;
  const scheduledToday = blocks.filter((b) => b.date === date).length;

  const zoomTo = useCallback((next: number, anchor?: ZoomAnchor) => {
    const z = clamp(Math.round(next * 1000) / 1000, MIN_ZOOM, MAX_ZOOM);
    const el = scrollRef.current;
    if (z === zoomRef.current) {
      if (el && anchor) {
        el.scrollLeft = anchor.contentX * z - anchor.offsetX;
        el.scrollTop = anchor.contentY * z - anchor.offsetY;
      }
      zoomAnchorRef.current = null;
      return;
    }
    zoomAnchorRef.current = anchor ?? null;
    zoomRef.current = z;
    setZoom(z);
  }, []);

  const suppressNextClick = useCallback(() => {
    suppressClickRef.current = true;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, 350);
  }, []);

  // After a zoom change, keep the chosen content point under the fingers or pointer.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const anchor = zoomAnchorRef.current;
    if (!el || !anchor) return;
    el.scrollLeft = anchor.contentX * zoom - anchor.offsetX;
    el.scrollTop = anchor.contentY * zoom - anchor.offsetY;
    zoomAnchorRef.current = null;
  }, [zoom]);

  // Trackpad pinch (ctrl + wheel) and ctrl + mouse wheel zoom around the pointer.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const offsetX = event.clientX - rect.left;
      const offsetY = event.clientY - rect.top;
      const current = zoomRef.current;
      const next = current * Math.exp(-event.deltaY * 0.0025);
      zoomTo(next, {
        contentX: (el.scrollLeft + offsetX) / current,
        contentY: (el.scrollTop + offsetY) / current,
        offsetX,
        offsetY,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [isEmpty, zoomTo]);

  // Move a dragged card until the pointer is released.
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dxPx = event.clientX - drag.startX;
      const dyPx = event.clientY - drag.startY;
      const threshold = event.pointerType === "touch" ? 8 : 5;
      if (!drag.moved && Math.hypot(dxPx, dyPx) < threshold) return;
      drag.moved = true;
      const next = {
        ...offsetsRef.current,
        [drag.key]: {
          dx: Math.round(drag.baseDx + dxPx / drag.zoom),
          dy: Math.round(drag.baseDy + dyPx / drag.zoom),
        },
      };
      offsetsRef.current = next;
      setOffsets(next);
    };
    const onEnd = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      if (drag.moved) {
        persistOffsets(offsetsRef.current);
        suppressNextClick();
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    };
  }, [suppressNextClick]);

  useEffect(
    () => () => {
      if (suppressTimerRef.current !== null) window.clearTimeout(suppressTimerRef.current);
    },
    [],
  );

  const toggleCollapsed = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const fitView = (minZoom = 0.45) => {
    const el = scrollRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (cw <= 0 || ch <= 0) return;
    const z = clamp(
      Math.min((cw - 32) / layout.width, (ch - 32) / layout.height, 1.15),
      minZoom,
      1.35,
    );
    zoomTo(z);
    el.scrollTo({ left: 0, top: 0 });
  };

  /** Put a card back where it was when a second finger starts a pinch. */
  const cancelNodeDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (!drag.moved) return;
    const next = { ...offsetsRef.current };
    if (drag.baseDx === 0 && drag.baseDy === 0) delete next[drag.key];
    else next[drag.key] = { dx: drag.baseDx, dy: drag.baseDy };
    offsetsRef.current = next;
    setOffsets(next);
    persistOffsets(next);
    suppressNextClick();
  };

  const startPinch = () => {
    const el = scrollRef.current;
    const points = Array.from(pointsRef.current.entries());
    const first = points[0];
    const second = points[1];
    if (!el || !first || !second) return;
    const [idA, a] = first;
    const [idB, b] = second;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const rect = el.getBoundingClientRect();
    const current = zoomRef.current;
    const midX = (a.x + b.x) / 2 - rect.left;
    const midY = (a.y + b.y) / 2 - rect.top;
    pinchRef.current = {
      idA,
      idB,
      startDist: Math.max(dist, 1),
      startZoom: current,
      contentX: (el.scrollLeft + midX) / current,
      contentY: (el.scrollTop + midY) / current,
    };
    zoomAnchorRef.current = null;
  };

  const handleCanvasPointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") return;
    const points = pointsRef.current;
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (points.size === 2) {
      // Second finger down: drop a drag or pan and pinch zoom instead.
      cancelNodeDrag();
      panRef.current = null;
      startPinch();
    }
  };

  const handleCanvasPointerMoveCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") return;
    const points = pointsRef.current;
    if (!points.has(event.pointerId)) return;
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pinch = pinchRef.current;
    const el = scrollRef.current;
    if (!pinch || !el) return;
    const a = points.get(pinch.idA);
    const b = points.get(pinch.idB);
    if (!a || !b) return;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const nextZoom = (pinch.startZoom * dist) / pinch.startDist;
    const rect = el.getBoundingClientRect();
    zoomTo(nextZoom, {
      contentX: pinch.contentX,
      contentY: pinch.contentY,
      offsetX: (a.x + b.x) / 2 - rect.left,
      offsetY: (a.y + b.y) / 2 - rect.top,
    });
  };

  const handleCanvasPointerEndCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") return;
    const points = pointsRef.current;
    points.delete(event.pointerId);
    const pinch = pinchRef.current;
    if (!pinch || (event.pointerId !== pinch.idA && event.pointerId !== pinch.idB)) return;
    pinchRef.current = null;
    zoomAnchorRef.current = null;
    suppressNextClick();
    const remaining = points.entries().next();
    const el = scrollRef.current;
    if (!remaining.done && el) {
      const [id, point] = remaining.value;
      panRef.current = {
        pointerId: id,
        startX: point.x,
        startY: point.y,
        left: el.scrollLeft,
        top: el.scrollTop,
      };
    }
  };

  const handleCanvasClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
    event.stopPropagation();
    event.preventDefault();
  };

  useEffect(() => {
    if (fittedRef.current || isEmpty) return;
    fittedRef.current = true;
    // Keep node text readable on first open; the Fit button can zoom out further.
    const id = requestAnimationFrame(() => fitView(0.62));
    return () => cancelAnimationFrame(id);
    // Fit once when the flow first has content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEmpty, layout.width, layout.height]);

  const resetLayout = () => {
    offsetsRef.current = {};
    setOffsets({});
    persistOffsets({});
    showToast("Node positions reset.", "default");
  };

  const startEdit = (taskId: string, title: string, subtaskId?: string, isNew = false) => {
    setEditDraft(title);
    setEditing({ taskId, subtaskId, isNew });
  };

  const commitEdit = () => {
    const current = editing;
    const title = editDraft.trim();
    setEditing(null);
    if (!current) return;
    const state = useAppStore.getState();
    const task = state.tasks.find((t) => t.id === current.taskId);
    if (!task) return;
    if (current.subtaskId) {
      if (!title) {
        if (current.isNew) void deleteSubtask(task.id, current.subtaskId);
        return;
      }
      if (
        task.subtasks.some((s) => s.id === current.subtaskId && s.title !== title)
      ) {
        const subtasks = task.subtasks.map((s) =>
          s.id === current.subtaskId ? { ...s, title } : s,
        );
        void updateTask(task.id, { subtasks });
      }
    } else if (title && title !== task.title) {
      void updateTask(task.id, { title });
    }
  };

  const cancelEdit = () => {
    const current = editing;
    setEditing(null);
    if (current?.subtaskId && current.isNew) {
      void deleteSubtask(current.taskId, current.subtaskId);
    }
  };

  const addChildSubtask = async (taskId: string, parentId: string | null) => {
    const state = useAppStore.getState();
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const id = uid();
    const subtasks = [
      ...task.subtasks,
      { id, title: "", done: false, parentId },
    ];
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(`task:${taskId}`);
      if (parentId) {
        const byId = new Map(task.subtasks.map((s) => [s.id, s]));
        let cursor: string | null | undefined = parentId;
        while (cursor) {
          next.delete(`sub:${cursor}`);
          cursor = byId.get(cursor)?.parentId ?? null;
        }
      }
      return next;
    });
    await updateTask(taskId, { subtasks });
    setEditDraft("");
    setEditing({ taskId, subtaskId: id, isNew: true });
  };

  const addTaskInProject = async (projectId: string | null) => {
    const created = await useAppStore.getState().addTask({
      title: "New task",
      projectId,
    });
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(projectId ? `group:${projectId}` : "group:inbox");
      return next;
    });
    setEditDraft("New task");
    setEditing({ taskId: created.id });
  };

  const handleQuickAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = quick.trim();
    if (!text) return;
    const parsed = parseNaturalTask(text, new Date());
    const created = await useAppStore.getState().addTask({
      title: parsed.title,
      priority: parsed.priority,
      tags: parsed.tags,
      estimateMinutes: parsed.estimateMinutes ?? 30,
      deadline: parsed.deadline,
      energy: parsed.energy ?? "medium",
    });
    setQuick("");
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete("group:inbox");
      return next;
    });
    showToast(`Added “${created.title}” to the flow.`, "success");
  };

  const handleToggleTask = async (task: Task) => {
    const ok = await toggleTask(task.id);
    if (!ok) {
      const state = useAppStore.getState();
      const fresh = state.tasks.find((t) => t.id === task.id);
      const blockers = fresh ? getBlockingTasks(fresh, state.tasks) : [];
      showToast(
        blockers.length > 0
          ? `Blocked by: ${blockers.map((b) => b.title).join(", ")}`
          : "This task is still blocked.",
        "warn",
      );
    }
  };

  const scheduleTaskHere = (taskId: string) => {
    void scheduleTaskAtNextSlot(taskId, date);
  };

  const unscheduleTaskWithToast = (task: Task) => {
    void unscheduleTask(task.id).then(() => {
      showToast(`Moved “${task.title}” back to the backlog.`, "default");
    });
  };

  const taskMenuItems = (task: Task): PlannerMenuItem[] => {
    const block = blockByTask.get(task.id);
    const blockToday = block && block.date === date ? block : undefined;
    const otherDay = block && block.date !== date ? block : undefined;
    return [
      {
        label: "Edit title",
        icon: <Pencil className="h-3.5 w-3.5" />,
        onSelect: () => startEdit(task.id, task.title),
      },
      {
        label: "Open details",
        icon: <ExternalLink className="h-3.5 w-3.5" />,
        onSelect: () => openTask(task.id),
      },
      {
        label: "Add subtask",
        icon: <Plus className="h-3.5 w-3.5" />,
        onSelect: () => void addChildSubtask(task.id, null),
      },
      {
        label: "Start focus",
        icon: <Play className="h-3.5 w-3.5" fill="currentColor" />,
        separatorBefore: true,
        onSelect: () => {
          startFocus(task.id, "countdown");
        },
      },
      blockToday
        ? {
            label: "Unschedule",
            icon: <CalendarOff className="h-3.5 w-3.5" />,
            onSelect: () => unscheduleTaskWithToast(task),
          }
        : otherDay
          ? {
              label: "Move to this day",
              icon: <CalendarPlus className="h-3.5 w-3.5" />,
              onSelect: () => scheduleTaskHere(task.id),
            }
          : {
              label: "Schedule at next slot",
              icon: <CalendarPlus className="h-3.5 w-3.5" />,
              onSelect: () => scheduleTaskHere(task.id),
            },
      ...(otherDay
        ? [
            {
              label: "Unschedule",
              icon: <CalendarOff className="h-3.5 w-3.5" />,
              onSelect: () => unscheduleTaskWithToast(task),
            },
          ]
        : []),
      {
        label: "Mark complete",
        icon: <Check className="h-3.5 w-3.5" />,
        separatorBefore: true,
        onSelect: () => void handleToggleTask(task),
      },
      {
        label: "Delete task",
        icon: <Trash2 className="h-3.5 w-3.5" />,
        danger: true,
        separatorBefore: true,
        onSelect: () => {
          void deleteTask(task.id).then(() => {
            showToast(`Deleted “${task.title}”.`, "default");
          });
        },
      },
    ];
  };

  const subtaskMenuItems = (task: Task, sub: SubTask): PlannerMenuItem[] => [
    {
      label: "Edit title",
      icon: <Pencil className="h-3.5 w-3.5" />,
      onSelect: () => startEdit(task.id, sub.title, sub.id),
    },
    {
      label: sub.done ? "Mark not done" : "Mark done",
      icon: sub.done ? (
        <RotateCcw className="h-3.5 w-3.5" />
      ) : (
        <Check className="h-3.5 w-3.5" />
      ),
      onSelect: () => void toggleSubtask(task.id, sub.id),
    },
    {
      label: "Add nested subtask",
      icon: <Plus className="h-3.5 w-3.5" />,
      onSelect: () => void addChildSubtask(task.id, sub.id),
    },
    {
      label: "Open parent task",
      icon: <ExternalLink className="h-3.5 w-3.5" />,
      onSelect: () => openTask(task.id),
    },
    {
      label: "Delete subtask",
      icon: <Trash2 className="h-3.5 w-3.5" />,
      danger: true,
      separatorBefore: true,
      onSelect: () => void deleteSubtask(task.id, sub.id),
    },
  ];

  const labelForNode = (node: FlowNode): string => {
    if (node.kind === "root") return "Plan";
    if (node.kind === "group") {
      const project = node.projectId
        ? projects.find((p) => p.id === node.projectId)
        : null;
      return project ? project.name : "No project";
    }
    const task = node.taskId ? taskById.get(node.taskId) : undefined;
    if (node.kind === "task") return task?.title || "Task";
    const sub = task?.subtasks.find((s) => s.id === node.subtaskId);
    return sub?.title || "New subtask";
  };

  const activateNode = (node: FlowNode) => {
    if (node.kind === "group") {
      toggleCollapsed(node.key);
      return;
    }
    if ((node.kind === "task" || node.kind === "sub") && node.taskId) {
      openTask(node.taskId);
    }
  };

  const handleNodeClick = (
    event: ReactMouseEvent<HTMLDivElement>,
    node: FlowNode,
  ) => {
    const target = event.target as HTMLElement;
    if (target.closest("button, input, textarea, a")) return;
    if (node.kind === "root") return;
    activateNode(node);
  };

  const handleNodeKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
    node: FlowNode,
  ) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      if (node.kind !== "root") activateNode(node);
      return;
    }
    if (event.key !== "F2") return;
    const task = node.taskId ? taskById.get(node.taskId) : undefined;
    if (!task) return;
    event.preventDefault();
    event.stopPropagation();
    if (node.kind === "task") {
      startEdit(task.id, task.title);
    } else if (node.kind === "sub") {
      const sub = task.subtasks.find((s) => s.id === node.subtaskId);
      if (sub) startEdit(task.id, sub.title, sub.id);
    }
  };

  const handleNodePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
    key: string,
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("button, input, textarea, a, [role='menu']")) return;
    event.stopPropagation();
    if (pinchRef.current) return;
    const base = offsetsRef.current[key] ?? { dx: 0, dy: 0 };
    dragRef.current = {
      key,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseDx: base.dx,
      baseDy: base.dy,
      moved: false,
      zoom: zoomRef.current,
    };
  };

  const handlePanPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (pinchRef.current) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-flow-node], button, input, a")) return;
    const el = event.currentTarget;
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    };
    if (event.pointerType === "mouse") {
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is optional for panning.
      }
    }
  };

  const handlePanPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    const el = event.currentTarget;
    el.scrollLeft = pan.left - (event.clientX - pan.startX);
    el.scrollTop = pan.top - (event.clientY - pan.startY);
  };

  const handlePanPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    panRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already be released.
    }
  };

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-transparent">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2 sm:px-4">
        <div className="hidden min-w-0 items-center gap-2 text-xs sm:flex">
          <Workflow className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="shrink-0 font-medium text-fg">Flow</span>
          <span className="hidden truncate text-[11px] text-muted xl:inline">
            Drag cards to arrange. Drag empty space to pan. Pinch to zoom.
          </span>
        </div>
        <form
          onSubmit={(event) => void handleQuickAdd(event)}
          className="flex min-w-0 flex-1 items-center gap-1.5 sm:max-w-xs"
        >
          <input
            value={quick}
            onChange={(event) => setQuick(event.target.value)}
            placeholder='Add a task — "Report !p1 45m"'
            aria-label="Quick add task to flow"
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-2/60 px-3 text-xs text-fg outline-none placeholder:text-muted/80 focus:border-accent/50 [@media(pointer:coarse)]:h-10"
          />
          <button
            type="submit"
            disabled={!quick.trim()}
            aria-label="Add task to flow"
            title="Add task to flow"
            className="press btn-primary grid h-9 w-9 shrink-0 place-items-center rounded-lg transition hover:brightness-105 disabled:opacity-40 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => fitView()}
            title="Fit flowchart to view"
            aria-label="Fit flowchart to view"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2/50 px-2.5 text-[11px] font-medium text-muted transition hover:border-line-strong hover:text-fg [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:px-3"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Fit</span>
          </button>
          <div className="flex items-center rounded-lg border border-line bg-surface-2/50">
            <button
              type="button"
              onClick={() => zoomTo(zoom - 0.1)}
              aria-label="Zoom out"
              title="Zoom out"
              className="grid h-9 w-8 place-items-center rounded-l-lg text-muted transition hover:bg-surface-3 hover:text-fg [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-10 text-center text-[11px] tabular-nums text-muted [@media(pointer:coarse)]:w-11">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomTo(zoom + 0.1)}
              aria-label="Zoom in"
              title="Zoom in"
              className="grid h-9 w-8 place-items-center rounded-r-lg text-muted transition hover:bg-surface-3 hover:text-fg [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={resetLayout}
            title="Reset node positions"
            aria-label="Reset node positions"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2/50 px-2.5 text-[11px] font-medium text-muted transition hover:border-line-strong hover:text-fg [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:px-3"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Reset layout</span>
          </button>
        </div>
      </div>

      {isEmpty ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-line bg-surface-2/60 text-muted">
            <Workflow className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-medium">No flow yet</p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
              Add a task above, or create a project in Tasks, to map your plan as a
              flowchart.
            </p>
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          onPointerDown={handlePanPointerDown}
          onPointerMove={handlePanPointerMove}
          onPointerUp={handlePanPointerEnd}
          onPointerCancel={handlePanPointerEnd}
          onPointerDownCapture={handleCanvasPointerDownCapture}
          onPointerMoveCapture={handleCanvasPointerMoveCapture}
          onPointerUpCapture={handleCanvasPointerEndCapture}
          onPointerCancelCapture={handleCanvasPointerEndCapture}
          onClickCapture={handleCanvasClickCapture}
          className="scroll-thin relative min-h-0 flex-1 cursor-grab touch-none select-none overflow-auto bg-surface/10 active:cursor-grabbing"
        >
          <div
            style={{ width: layout.width * zoom, height: layout.height * zoom }}
            className="relative"
          >
            <div
              style={{
                width: layout.width,
                height: layout.height,
                transform: `scale(${zoom})`,
                transformOrigin: "top left",
              }}
              className="relative"
            >
              <svg
                width={layout.width}
                height={layout.height}
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                className="pointer-events-none absolute inset-0 z-0"
                aria-hidden
              >
                <defs>
                  <marker
                    id="flow-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#4c4c5a" />
                  </marker>
                </defs>
                {edges.map((edge) => (
                  <path
                    key={edge.key}
                    d={edge.d}
                    fill="none"
                    stroke="#3c3c48"
                    strokeWidth="1.5"
                    markerEnd="url(#flow-arrow)"
                  />
                ))}
              </svg>

              {nodes.map((node) => {
                const label = labelForNode(node);
                const posStyle: CSSProperties = {
                  left: node.x,
                  top: node.y,
                  width: node.w,
                  height: node.h,
                };
                const toggleButton =
                  node.hasChildren && node.kind !== "root" ? (
                    <button
                      type="button"
                      aria-label={
                        node.collapsed ? `Expand ${label}` : `Collapse ${label}`
                      }
                      title={
                        node.collapsed
                          ? `Expand branch (${node.childCount})`
                          : "Collapse branch"
                      }
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleCollapsed(node.key);
                      }}
                      onPointerDown={(event) => event.stopPropagation()}
                      className="tap-target absolute -right-2.5 top-1/2 z-20 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full border border-line-strong bg-surface text-muted shadow-sm transition hover:border-accent/60 hover:text-fg"
                    >
                      <ChevronRight
                        className={cn(
                          "h-3 w-3 transition-transform",
                          !node.collapsed && "rotate-90",
                        )}
                      />
                    </button>
                  ) : null;

                if (node.kind === "root") {
                  return (
                    <div
                      key={node.key}
                      data-flow-node
                      style={posStyle}
                      className="absolute"
                    >
                      <div
                        onPointerDown={(event) => handleNodePointerDown(event, node.key)}
                        className="flex h-full w-full cursor-grab touch-none select-none items-center gap-2.5 rounded-2xl border border-accent/35 bg-surface px-3 shadow-sm active:cursor-grabbing"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
                          <Workflow className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            title={formatLongDate(date)}
                            className="truncate text-xs font-semibold"
                          >
                            {date === todayKey(now)
                              ? "Today's plan"
                              : `Plan · ${formatDayLabel(date, now)}`}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-muted">
                            {openTasks.length} open · {scheduledToday} scheduled
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (node.kind === "group") {
                  const project = node.projectId
                    ? (projects.find((p) => p.id === node.projectId) ?? null)
                    : null;
                  const groupTasks = openTasks.filter((task) =>
                    project
                      ? task.projectId === project.id
                      : !task.projectId ||
                        !projects.some((p) => p.id === task.projectId),
                  );
                  const expanded = !node.collapsed;
                  const items: PlannerMenuItem[] = [
                    {
                      label: project ? "New task in project" : "New task",
                      icon: <Plus className="h-3.5 w-3.5" />,
                      onSelect: () => void addTaskInProject(project?.id ?? null),
                    },
                    {
                      label: expanded ? "Collapse branch" : "Expand branch",
                      icon: (
                        <ChevronRight
                          className={cn(
                            "h-3.5 w-3.5 transition-transform",
                            expanded && "rotate-90",
                          )}
                        />
                      ),
                      onSelect: () => toggleCollapsed(node.key),
                    },
                  ];
                  return (
                    <div
                      key={node.key}
                      data-flow-node
                      style={posStyle}
                      className="absolute"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`${label}, ${groupTasks.length} open tasks`}
                        onPointerDown={(event) =>
                          handleNodePointerDown(event, node.key)
                        }
                        onClick={(event) => handleNodeClick(event, node)}
                        onKeyDown={(event) => handleNodeKeyDown(event, node)}
                        className="flex h-full w-full cursor-grab touch-none select-none items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-left shadow-sm outline-none transition hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent/60 active:cursor-grabbing"
                      >
                        {project ? (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: project.color }}
                          />
                        ) : (
                          <Inbox className="h-4 w-4 shrink-0 text-accent" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold">
                            {project ? project.name : "No project"}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-muted">
                            {groupTasks.length} open task
                            {groupTasks.length === 1 ? "" : "s"}
                            {node.collapsed && node.childCount > 0
                              ? ` · ${node.childCount} hidden`
                              : ""}
                          </p>
                        </div>
                        <PlannerMenu
                          label={`Options for ${label}`}
                          items={items}
                          menuScale={1 / zoom}
                          buttonClassName="h-7 w-7 shrink-0"
                        />
                      </div>
                      {toggleButton}
                    </div>
                  );
                }

                if (node.kind === "task") {
                  const task = node.taskId ? taskById.get(node.taskId) : undefined;
                  if (!task) return null;
                  const isEditingTask =
                    editing?.taskId === task.id && !editing.subtaskId;
                  const block = blockByTask.get(task.id);
                  const blockToday =
                    block && block.date === date ? block : undefined;
                  const otherDay =
                    block && block.date !== date ? block : undefined;
                  const doneSubs = task.subtasks.filter((s) => s.done).length;
                  return (
                    <div
                      key={node.key}
                      data-flow-node
                      style={posStyle}
                      className="absolute"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`${task.title}, task`}
                        onPointerDown={(event) =>
                          handleNodePointerDown(event, node.key)
                        }
                        onClick={(event) => handleNodeClick(event, node)}
                        onKeyDown={(event) => handleNodeKeyDown(event, node)}
                        className="relative flex h-full w-full cursor-grab touch-none select-none flex-col justify-center gap-1 rounded-xl border border-line bg-surface py-2 pl-3 pr-1.5 text-left shadow-sm outline-none transition hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent/60 active:cursor-grabbing"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "absolute inset-y-0 left-0 w-1 rounded-l-xl",
                            PRIORITY_META[task.priority].bar,
                          )}
                        />
                        <div className="flex items-start gap-1.5">
                          <button
                            type="button"
                            aria-label={`Complete ${task.title}`}
                            title="Mark complete"
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleToggleTask(task);
                            }}
                            onPointerDown={(event) => event.stopPropagation()}
                            className="tap-target relative mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-line-strong bg-surface-2 transition hover:border-accent/70 hover:bg-accent/10"
                          >
                            <Check className="h-3 w-3 text-muted opacity-70" />
                          </button>
                          {isEditingTask ? (
                            <FlowTitleInput
                              value={editDraft}
                              onChange={setEditDraft}
                              onCommit={commitEdit}
                              onCancel={cancelEdit}
                              label={`Edit title for ${task.title}`}
                            />
                          ) : (
                            <p
                              title={task.title}
                              className="line-clamp-2 min-w-0 flex-1 text-xs font-medium leading-snug"
                            >
                              {task.title}
                            </p>
                          )}
                          <PlannerMenu
                            label={`Options for ${task.title}`}
                            items={taskMenuItems(task)}
                            menuScale={1 / zoom}
                            buttonClassName="-mr-0.5 -mt-1 h-7 w-7 shrink-0"
                          />
                        </div>
                        <div className="flex items-center gap-2 pl-[26px] text-[10px] tabular-nums text-muted">
                          <span className="inline-flex shrink-0 items-center gap-1">
                            <Timer className="h-3 w-3" />
                            {formatMinutes(task.estimateMinutes)}
                          </span>
                          {blockToday ? (
                            <span
                              title={`Scheduled ${formatTimeOfDay(
                                blockToday.startMinutes,
                              )}–${formatTimeOfDay(
                                blockToday.startMinutes + blockToday.durationMinutes,
                              )}`}
                              className="inline-flex shrink-0 items-center rounded bg-accent/10 px-1.5 py-0.5 text-accent"
                            >
                              {formatTimeOfDay(blockToday.startMinutes)}
                            </span>
                          ) : otherDay ? (
                            <span
                              title={`Scheduled ${formatDayLabel(otherDay.date, now)}`}
                              className="inline-flex shrink-0 items-center rounded border border-line px-1.5 py-0.5"
                            >
                              {formatDayLabel(otherDay.date, now)}
                            </span>
                          ) : null}
                          {task.subtasks.length > 0 ? (
                            <span className="shrink-0">
                              {doneSubs}/{task.subtasks.length}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      {toggleButton}
                    </div>
                  );
                }

                const task = node.taskId ? taskById.get(node.taskId) : undefined;
                const sub = task?.subtasks.find((s) => s.id === node.subtaskId);
                if (!task || !sub) return null;
                const isEditingSub =
                  editing?.taskId === task.id &&
                  editing.subtaskId === sub.id;
                return (
                  <div
                    key={node.key}
                    data-flow-node
                    style={posStyle}
                    className="absolute z-10"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`${sub.title || "New subtask"}, subtask`}
                      onPointerDown={(event) =>
                        handleNodePointerDown(event, node.key)
                      }
                      onClick={(event) => handleNodeClick(event, node)}
                      onKeyDown={(event) => handleNodeKeyDown(event, node)}
                      className="flex h-full w-full cursor-grab touch-none select-none items-center gap-1.5 rounded-xl border border-line bg-surface-2/80 px-2 text-left shadow-sm outline-none transition hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent/60 active:cursor-grabbing"
                    >
                      <button
                        type="button"
                        aria-label={
                          sub.done
                            ? `Mark ${sub.title} not done`
                            : `Complete ${sub.title || "subtask"}`
                        }
                        title={sub.done ? "Mark not done" : "Mark done"}
                        onClick={(event) => {
                          event.stopPropagation();
                          void toggleSubtask(task.id, sub.id);
                        }}
                        onPointerDown={(event) => event.stopPropagation()}
                        className={cn(
                          "tap-target relative grid h-4 w-4 shrink-0 place-items-center rounded border transition",
                          sub.done
                            ? "border-accent bg-accent text-black"
                            : "border-line-strong bg-surface hover:border-accent",
                        )}
                      >
                        {sub.done ? (
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                        ) : null}
                      </button>
                      {isEditingSub ? (
                        <FlowTitleInput
                          value={editDraft}
                          onChange={setEditDraft}
                          onCommit={commitEdit}
                          onCancel={cancelEdit}
                          label={`Edit subtask title ${sub.title}`}
                          placeholder="Subtask title…"
                          className="py-0.5"
                        />
                      ) : (
                        <span
                          title={sub.title}
                          className={cn(
                            "min-w-0 flex-1 truncate text-xs",
                            sub.done ? "text-muted line-through" : "text-fg/90",
                          )}
                        >
                          {sub.title || "New subtask"}
                        </span>
                      )}
                      <PlannerMenu
                        label={`Options for ${sub.title || "New subtask"}`}
                        items={subtaskMenuItems(task, sub)}
                        menuScale={1 / zoom}
                        buttonClassName="-mr-1 h-7 w-7 shrink-0"
                      />
                    </div>
                    {toggleButton}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
