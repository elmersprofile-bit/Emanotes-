import type { BacklinkSource, Note, Project, Task, WikiKind, WikiTarget } from "./types";

const WIKI_ATTR = /data-wiki-link="([^"]+)"/g;

/** All target ids referenced through wiki-link nodes inside stored HTML. */
export function extractWikiTargetIds(html: string): string[] {
  const ids = new Set<string>();
  if (!html) return [];
  WIKI_ATTR.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = WIKI_ATTR.exec(html)) !== null) {
    ids.add(match[1]);
  }
  return [...ids];
}

export function hasWikiLink(html: string, targetId: string): boolean {
  if (!html) return false;
  return html.includes(`data-wiki-link="${targetId}"`);
}

/** Everything that can be linked with [[ in the editor. */
export function getWikiTargets(input: {
  notes: Note[];
  tasks: Task[];
  projects: Project[];
}): WikiTarget[] {
  const notes: WikiTarget[] = input.notes
    .filter((n) => !n.isDaily)
    .map((n) => ({ id: n.id, label: n.title.trim() || "Untitled note", kind: "note" as const }));
  const tasks: WikiTarget[] = input.tasks.map((t) => ({
    id: t.id,
    label: t.title.trim() || "Untitled task",
    kind: "task" as const,
  }));
  const projects: WikiTarget[] = input.projects.map((p) => ({
    id: p.id,
    label: p.name.trim() || "Untitled project",
    kind: "project" as const,
  }));
  return [...notes, ...tasks, ...projects];
}

/** Items whose text contains a wiki-link pointing at `targetId`. */
export function getBacklinks(
  targetId: string,
  input: { notes: Note[]; tasks: Task[]; projects: Project[] },
): BacklinkSource[] {
  const sources: BacklinkSource[] = [];

  for (const note of input.notes) {
    if (note.id === targetId) continue;
    if (hasWikiLink(note.content, targetId)) {
      sources.push({
        id: note.id,
        title: note.title.trim() || "Untitled note",
        kind: "note",
      });
    }
  }
  for (const task of input.tasks) {
    if (task.id === targetId) continue;
    if (hasWikiLink(task.notes, targetId)) {
      sources.push({
        id: task.id,
        title: task.title.trim() || "Untitled task",
        kind: "task",
      });
    }
  }
  for (const project of input.projects) {
    if (project.id === targetId) continue;
    if (hasWikiLink(project.doc, targetId)) {
      sources.push({
        id: project.id,
        title: project.name.trim() || "Untitled project",
        kind: "project",
      });
    }
  }
  return sources;
}

export function wikiKindLabel(kind: WikiKind): string {
  if (kind === "note") return "Note";
  if (kind === "task") return "Task";
  return "Project";
}
