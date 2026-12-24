/** Pure helpers for the Overview screen (unit-tested). */
import type { ProjectDto } from "../../lib/hubTypes";

/** The most recently active projects that have todo items. */
export function recentProjects(projects: readonly ProjectDto[], limit = 5): ProjectDto[] {
  return projects
    .filter((p) => !p.hidden && p.total > 0)
    .slice()
    .sort((a, b) => Date.parse(b.lastActivity ?? "") - Date.parse(a.lastActivity ?? "") || b.percent - a.percent)
    .slice(0, limit);
}

/** Fraction (0..1) of the block's elapsed time, for the projection bar. */
export function blockProgress(start: string, end: string, now: number): number {
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 0;
  return Math.max(0, Math.min(1, (now - s) / (e - s)));
}
