/**
 * Resolves terminal path candidates to workspace files through `fs_resolve_link`, with one LRU
 * cache (500 entries, fully cleared on `fs:changed` – §2.6) shared by the Ctrl+click link
 * provider and the "Files in this terminal" panel.
 */
import { fsResolveLink, onFsChanged, type ResolvedLink } from "../../lib/ipc";

const LINK_CACHE_LIMIT = 500;
const ABSOLUTE_RE = /^(?:[A-Za-z]:[\\/]|~?[\\/])/;

const linkCache = new Map<string, ResolvedLink | null>();
let linkCacheListenerInstalled = false;

function cacheKey(workspaceId: string, baseRel: string, candidate: string): string {
  return `${workspaceId}\0${baseRel}\0${candidate}`;
}

function cacheGet(key: string): ResolvedLink | null | undefined {
  if (!linkCache.has(key)) return undefined;
  const value = linkCache.get(key) ?? null;
  linkCache.delete(key);
  linkCache.set(key, value); // most recently used moves to the end (LRU)
  return value;
}

function cacheSet(key: string, value: ResolvedLink | null): void {
  if (linkCache.size >= LINK_CACHE_LIMIT) {
    const oldest = linkCache.keys().next().value;
    if (oldest !== undefined) linkCache.delete(oldest);
  }
  linkCache.set(key, value);
}

export function installLinkCacheInvalidation(): void {
  if (linkCacheListenerInstalled) return;
  linkCacheListenerInstalled = true;
  void onFsChanged(() => linkCache.clear());
}

/** The existing workspace file `candidate` names (relative to `baseRel` first), or `null`. */
export async function resolveLinkCached(workspaceId: string, baseRel: string, candidate: string): Promise<ResolvedLink | null> {
  installLinkCacheInvalidation();
  const key = cacheKey(workspaceId, baseRel, candidate);
  let resolved = cacheGet(key);
  if (resolved === undefined) {
    try {
      resolved = await fsResolveLink(workspaceId, baseRel, candidate);
    } catch {
      resolved = null;
    }
    // Agents name a file before they write it. The cache is cleared by changes inside the
    // workspace only, so a missing absolute path (maybe outside it, D-098) is asked again.
    if (resolved !== null || !ABSOLUTE_RE.test(candidate)) cacheSet(key, resolved);
  }
  return resolved;
}
