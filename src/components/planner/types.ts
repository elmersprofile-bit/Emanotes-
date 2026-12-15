export type PlannerDragData =
  | { type: "backlog"; taskId: string }
  | { type: "slot"; minutes: number }
  | { type: "block"; blockId: string; taskId: string; startMinutes: number }
  | { type: "day"; date: string }
  | { type: "unschedule" };

export interface ActiveDrag {
  type: "backlog" | "block";
  taskId: string;
  durationMinutes: number;
}
