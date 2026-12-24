/**
 * "Files in this terminal": the existing workspace files the open tab's output mentions, newest
 * first. The candidates come from the same extractor as the Ctrl+click links; only files that
 * resolve are listed, those outside the workspace only when a click may open them (D-098). Buffer text stays in the webview (rule 5).
 */
import type { ResolvedLink } from "../../lib/ipc";
import { outsideRel } from "../../lib/outsidePath";
import { extractLinkCandidates } from "./linkCandidates";

/** At most this many distinct candidates are resolved, so a long scrollback stays quick. */
export const MAX_CANDIDATES = 200;

export interface TerminalFile {
  /** Workspace-relative, or an outside `rel` (`lib/outsidePath`). */
  rel: string;
  /** Line (and column) of the newest mention that carried one; `null` when none did. */
  line: number | null;
  column: number | null;
}

/** Distinct candidate texts, newest first (last line first, right to left within a line). */
export function collectCandidates(lines: readonly string[], limit = MAX_CANDIDATES): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    const found = extractLinkCandidates(lines[i] ?? "");
    for (let j = found.length - 1; j >= 0 && out.length < limit; j--) {
      const text = found[j]!.text;
      if (seen.has(text)) continue;
      seen.add(text);
      out.push(text);
    }
  }
  return out;
}

/**
 * Resolves the candidates (newest first) and keeps one row per file, in the order of its newest
 * mention. A file's line comes from its newest mention that had a `:line` suffix.
 */
export async function resolveTerminalFiles(
  candidates: readonly string[],
  resolve: (candidate: string) => Promise<ResolvedLink | null>,
): Promise<TerminalFile[]> {
  const resolved = await Promise.all(candidates.map((c) => resolve(c).catch(() => null)));
  const byRel = new Map<string, TerminalFile>();
  for (const link of resolved) {
    if (!link) continue;
    const rel = link.outside ? outsideRel(link.outside) : link.rel;
    const row = byRel.get(rel);
    if (!row) byRel.set(rel, { rel, line: link.line, column: link.column });
    else if (row.line === null && link.line !== null) {
      row.line = link.line;
      row.column = link.column;
    }
  }
  return [...byRel.values()];
}
