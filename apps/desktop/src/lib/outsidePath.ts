/**
 * D-098: a file outside the workspace travels through the viewer as a `rel` that starts with
 * `//`, followed by its absolute path with `/` separators (`//C:/Users/a/plan.md`,
 * `///home/a/plan.md`). The workspace commands refuse such a `rel`, so it can only reach the
 * `fs_outside_*` commands, which serve nothing but files the user opened.
 */
const PREFIX = "//";

export function isOutsideRel(rel: string): boolean {
  return rel.startsWith(PREFIX);
}

export function outsideRel(path: string): string {
  return PREFIX + path.replace(/\\/g, "/");
}

/** The absolute path of an outside `rel`. */
export function outsidePathOf(rel: string): string {
  return rel.slice(PREFIX.length);
}

/** What to call the file outside the viewer (prompts, tooltips): the absolute path, or the `rel` itself. */
export function displayPath(rel: string): string {
  return isOutsideRel(rel) ? outsidePathOf(rel) : rel;
}
