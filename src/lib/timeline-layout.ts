export interface TimelineLayoutEntry {
  id: string;
  startMinutes: number;
  durationMinutes: number;
}

export interface TimelineColumnPlacement {
  /** Zero-based column inside the overlap cluster. */
  column: number;
  /** Number of equal-width columns in the cluster. */
  columnCount: number;
}

interface LayoutItem {
  id: string;
  start: number;
  end: number;
}

/**
 * Pack time blocks into equal-width side-by-side columns.
 *
 * Blocks that overlap (directly or through a chain of overlaps) form one
 * cluster. Inside a cluster, each block takes the first column that is free at
 * its start time; all blocks in the cluster then share the same column count.
 * Blocks that only touch (one ends when the next starts) never share a cluster.
 *
 * The order is deterministic: start time, then longer block first, then id.
 */
export function packTimelineColumns(
  entries: TimelineLayoutEntry[],
): Map<string, TimelineColumnPlacement> {
  const result = new Map<string, TimelineColumnPlacement>();
  const items: LayoutItem[] = entries
    .map((entry) => ({
      id: entry.id,
      start: entry.startMinutes,
      end: entry.startMinutes + Math.max(1, entry.durationMinutes),
    }))
    .sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));

  let index = 0;
  while (index < items.length) {
    let clusterEnd = items[index].end;
    let next = index + 1;
    while (next < items.length && items[next].start < clusterEnd) {
      clusterEnd = Math.max(clusterEnd, items[next].end);
      next += 1;
    }

    const columns: number[] = [];
    const placed: { id: string; column: number }[] = [];
    for (let i = index; i < next; i += 1) {
      const item = items[i];
      let column = columns.findIndex((end) => end <= item.start);
      if (column === -1) {
        column = columns.length;
        columns.push(item.end);
      } else {
        columns[column] = item.end;
      }
      placed.push({ id: item.id, column });
    }

    const columnCount = columns.length;
    for (const item of placed) {
      result.set(item.id, { column: item.column, columnCount });
    }
    index = next;
  }

  return result;
}
