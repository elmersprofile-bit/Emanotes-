export type PlannerDragData =
  | { type: "backlog"; taskId: string }
  | { type: "slot"; minutes: number }
  | { type: "block"; blockId: string; taskId: string; startMinutes: number };

export interface ActiveDrag {
  type: "backlog" | "block";
  taskId: string;
  durationMinutes: number;
}
