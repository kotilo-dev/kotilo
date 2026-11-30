/**
 * Split pane (DESIGN_SYSTEM §7.3, M4): a workspace's terminal panel shows its active tab on
 * the left and, when that tab has a split, its partner on the right. Pure layout rules;
 * `terminalStore` applies them and persists the pairs (`splits`) in the `terminals` slice.
 */

export interface SplitTargets {
  /** Tab on the left half (the workspace's active tab). */
  left: string;
  /** Tab on the right half. */
  right: string;
}

function neighborOf(tabIds: readonly string[], tabId: string): string | null {
  const idx = tabIds.indexOf(tabId);
  if (idx === -1) return null;
  return tabIds[idx + 1] ?? tabIds[idx - 1] ?? null;
}

/**
 * "Split right" on a tab (tab menu, or dragging the tab onto the right half): that tab goes
 * right. The left keeps the active tab, or its neighbour when the tab itself is active.
 * `null` when there is no second tab to show.
 */
export function splitTabToRight(tabIds: readonly string[], activeTabId: string | null, tabId: string): SplitTargets | null {
  if (!tabIds.includes(tabId)) return null;
  if (activeTabId && activeTabId !== tabId && tabIds.includes(activeTabId)) return { left: activeTabId, right: tabId };
  const left = neighborOf(tabIds, tabId);
  return left ? { left, right: tabId } : null;
}

/**
 * The header split button of a pane: the pane stays on the left and its neighbour opens on
 * the right. `null` when it is the only tab (the caller opens a new terminal for the right).
 */
export function splitBeside(tabIds: readonly string[], tabId: string): SplitTargets | null {
  const right = neighborOf(tabIds, tabId);
  return right ? { left: tabId, right } : null;
}

/**
 * Per-tab split pairs: the owner (left) tab id → its right-half tab id. Every tab can have its own
 * split; a tab without a pair is shown alone. Right-half tabs have no button in the tab strip.
 */
export type SplitPairs = Readonly<Record<string, string>>;

/** `pairs` without any pair that involves `tabId` (as the owner or as the right half). */
export function withoutTab(pairs: SplitPairs, tabId: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [left, right] of Object.entries(pairs)) {
    if (left !== tabId && right !== tabId) out[left] = right;
  }
  return out;
}

/** `pairs` with `left → right`; earlier pairs that involve either tab are dissolved. */
export function pairTabs(pairs: SplitPairs, left: string, right: string): Record<string, string> {
  return { ...withoutTab(withoutTab(pairs, left), right), [left]: right };
}

/** The owner of a right-half tab, or `null` when the tab is not anyone's right half. */
export function ownerOf(pairs: SplitPairs, tabId: string): string | null {
  return Object.keys(pairs).find((left) => pairs[left] === tabId) ?? null;
}

/** Tab ids with a button in the strip: every tab except the right halves. */
export function stripTabIds(tabIds: readonly string[], pairs: SplitPairs): string[] {
  const hidden = new Set(Object.values(pairs));
  return tabIds.filter((id) => !hidden.has(id));
}

/** Pairs as tab index pairs for `state.json`. */
export function serializePairs(tabIds: readonly string[], pairs: SplitPairs): [number, number][] {
  const out: [number, number][] = [];
  for (const [left, right] of Object.entries(pairs)) {
    const l = tabIds.indexOf(left);
    const r = tabIds.indexOf(right);
    if (l !== -1 && r !== -1 && l !== r) out.push([l, r]);
  }
  return out;
}

/**
 * Restores the pairs from `state.json`: `splits` index pairs, or the older single `splitIndex`
 * (the right half of the active tab). Invalid, equal or overlapping indices are skipped.
 */
export function restorePairs(tabIds: readonly string[], activeIndex: number, splits: unknown, legacySplitIndex: unknown): Record<string, string> {
  const valid = (i: unknown): i is number => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < tabIds.length;
  const raw: unknown[] = Array.isArray(splits) ? splits : valid(legacySplitIndex) ? [[activeIndex, legacySplitIndex]] : [];
  let pairs: Record<string, string> = {};
  for (const entry of raw) {
    if (!Array.isArray(entry) || !valid(entry[0]) || !valid(entry[1]) || entry[0] === entry[1]) continue;
    const left = tabIds[entry[0]]!;
    const right = tabIds[entry[1]]!;
    if (left in pairs || ownerOf(pairs, left) || right in pairs || ownerOf(pairs, right)) continue;
    pairs = { ...pairs, [left]: right };
  }
  return pairs;
}
