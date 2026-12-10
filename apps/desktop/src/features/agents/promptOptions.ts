/**
 * The numbered options of the permission dialog an agent shows at the bottom of its screen
 * (0.3.2). Claude Code's hook data does not list the dialog's options: the same request may show
 * "1. Yes / 2. Yes, and don't ask again … / 3. No" or only "1. Yes / 2. No" (an ask rule in auto
 * mode, subagent prompts), so a fixed "always = 2" key could answer No. The card reads the
 * pane's last rows (`readBufferTail`) and decides its buttons from what is actually on screen.
 */
import type { PermissionKeys } from "./permissionKeys";

export interface PromptOption {
  number: string;
  label: string;
  /** Hint-style dialogs (Cursor): the key the agent names after the label, in key notation (`Tab`, `y`). */
  key?: string;
}

/** Box-drawing borders and the cursor marks Ink/TUI dialogs draw around and before options. */
const BORDER = /^[\s│┃║|]+|[\s│┃║|]+$/g;
const OPTION = /^(?:[❯>›▶→▸*]\s*)?(\d{1,2})[.)]\s+(\S.*)$/;
const CURSOR = /^[❯>›▶→▸]/;
const YES = /^(yes|allow|always|approve)\b/i;
/** Two or more spaces inside a label: the gap before a description column. */
const COLUMN_GAP = /\S\s{2,}(?=\S)/;

/**
 * Codex's MCP approval form puts a description column after each label ("1. Allow    Run the
 * tool and continue"); the column starts at the same offset in every row, but the longest label
 * leaves only one space before it. The offset is read from a row with a wide gap and every label
 * is cut there. A dialog without such a gap keeps its labels.
 */
function cutDescriptions(options: PromptOption[], raw: readonly string[]): PromptOption[] {
  let offset = -1;
  for (const text of raw) {
    const gap = COLUMN_GAP.exec(text);
    if (gap) {
      offset = gap.index + gap[0].length;
      break;
    }
  }
  if (offset < 0) return options;
  return options.map((o, i) => ({ ...o, label: (raw[i] ?? o.label).slice(0, offset).trim() || o.label }));
}

interface Row {
  text: string;
  indent: number;
}

function cleanRow(raw: string): Row {
  // Only the left border is cut before measuring the indent: a wrapped label's continuation is
  // indented to the label's column inside the box.
  const inner = raw.replace(/^\s*[│┃║|]/, "").replace(/[│┃║|]\s*$/, "");
  const indent = inner.length - inner.trimStart().length;
  return { text: inner.replace(BORDER, "").trim(), indent };
}

/**
 * The last numbered dialog in `rows` (oldest first): consecutive options 1, 2, … with the
 * selection cursor on one of them (an agent's own numbered list in its answer has no cursor).
 * A row that is indented at least to the previous label's column continues that label (the TUI
 * wraps long labels itself). Empty when there is no such dialog.
 */
export function parsePromptOptions(rows: readonly string[]): PromptOption[] {
  let best: PromptOption[] = [];
  let current: PromptOption[] = [];
  let hasCursor = false;
  let labelColumn = -1;

  let rawLabels: string[] = [];

  const close = () => {
    if (current.length >= 2 && hasCursor) best = cutDescriptions(current, rawLabels);
    current = [];
    rawLabels = [];
    hasCursor = false;
    labelColumn = -1;
  };

  for (const raw of rows) {
    const row = cleanRow(raw);
    const m = OPTION.exec(row.text);
    if (m) {
      const number = m[1]!;
      if (String(current.length + 1) !== number) {
        close();
        if (number !== "1") continue;
      }
      current.push({ number, label: m[2]!.trim() });
      rawLabels.push(m[2]!);
      if (CURSOR.test(row.text)) hasCursor = true;
      labelColumn = row.indent + (row.text.length - m[2]!.length);
      continue;
    }
    if (current.length > 0 && row.text !== "" && labelColumn >= 0 && row.indent >= labelColumn) {
      const last = current[current.length - 1]!;
      last.label = `${last.label} ${row.text}`;
      rawLabels[rawLabels.length - 1] = `${rawLabels[rawLabels.length - 1]!} ${row.text}`;
      continue;
    }
    close();
  }
  close();
  return best;
}

/**
 * Cursor's dialog has no numbers: each option ends with the keys that pick it, e.g.
 * "Run (once) (y)", "Add Shell(npm) to allowlist? (tab)", "Skip … (esc or n)" (CLI 2026.12.04).
 */
const HINT_OPTION = /^(?:[❯>›▶→▸*]\s*)?(\S.*?)\s+\(((?:esc|tab|shift\+tab|enter|[a-z])(?:\s+or\s+(?:esc|tab|shift\+tab|enter|[a-z]))*)\)$/i;
const KEY_NAMES: Record<string, string> = { esc: "Esc", tab: "Tab", "shift+tab": "Shift+Tab", enter: "Enter" };

/** "esc or n" → "Esc": the first key named, in the adapter key notation. */
function hintKey(hint: string): string {
  const first = (hint.split(/\s+or\s+/i)[0] ?? hint).toLowerCase();
  return KEY_NAMES[first] ?? first;
}

/** The last run of at least two consecutive hint-style option rows in `rows`; empty when none. */
export function parseHintOptions(rows: readonly string[]): PromptOption[] {
  let best: PromptOption[] = [];
  let current: PromptOption[] = [];
  const close = () => {
    if (current.length >= 2) best = current;
    current = [];
  };
  for (const raw of rows) {
    const m = HINT_OPTION.exec(cleanRow(raw).text);
    if (!m) {
      close();
      continue;
    }
    current.push({ number: String(current.length + 1), label: m[1]!.trim(), key: hintKey(m[2]!) });
  }
  close();
  return best;
}

/** The dialog on screen: numbered options (most agents), else hint-style options (Cursor). */
export function parseDialogOptions(rows: readonly string[]): PromptOption[] {
  const numbered = parsePromptOptions(rows);
  return numbered.length > 0 ? numbered : parseHintOptions(rows);
}

const MAX_BUTTON_LABEL = 44;

/** "Yes, and don't ask again for npm commands in C:\x (shift+tab)" → "Don't ask again for npm commands…". */
export function shortAlwaysLabel(label: string, max = MAX_BUTTON_LABEL): string {
  let text = label.replace(/\s*\((?:esc|shift\+tab|tab|[a-z])\)\s*$/i, "").replace(/^yes,\s*(and\s+)?/i, "");
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function isDigitKey(key: string | undefined): boolean {
  return key !== undefined && /^\d{1,2}$/.test(key);
}

/**
 * The card's keys after looking at the screen. `strict`: the agent's options vary per prompt
 * (Claude Code), so without a parsed dialog there is no "always" button. Other agents keep their
 * definition's keys unless the parsed dialog proves there is no second "yes" answer.
 */
export function screenPermissionKeys(keys: PermissionKeys | null, options: readonly PromptOption[], strict: boolean): PermissionKeys | null {
  if (!keys) return null;
  const base: PermissionKeys = { allowOnce: keys.allowOnce, deny: keys.deny };
  if (!keys.alwaysAllow) return base;
  if (options.length === 0) return strict ? base : keys;
  // A hint-style dialog names each option's key: the "always" option is the one on that key.
  const keyed = options.some((o) => o.key !== undefined);
  const always = keyed ? options.find((o) => o.key === keys.alwaysAllow) : options.find((o) => o.number !== "1" && YES.test(o.label));
  if (!always) return base;
  const alwaysAllow = !keyed && isDigitKey(keys.alwaysAllow) ? always.number : keys.alwaysAllow;
  return { ...base, alwaysAllow, alwaysLabel: always.label };
}
