import { describe, expect, it } from "vitest";
import { parseDialogOptions, parseHintOptions, parsePromptOptions, screenPermissionKeys, shortAlwaysLabel } from "./promptOptions";

// Invented screens in the shape Claude Code draws its permission dialog.
const THREE_OPTIONS = [
  "● I'll run the tests.",
  "",
  "╭──────────────────────────────────────────────────────────────╮",
  "│ Bash command                                                 │",
  "│                                                              │",
  "│   npm test -- approval                                       │",
  "│   Run the approval tests                                     │",
  "│                                                              │",
  "│ Do you want to proceed?                                      │",
  "│ ❯ 1. Yes                                                     │",
  "│   2. Yes, and don't ask again for npm test commands in       │",
  "│      C:\\src\\orders-service                                   │",
  "│   3. No, and tell Claude what to do differently (esc)        │",
  "╰──────────────────────────────────────────────────────────────╯",
  "",
];

const YES_NO = [
  "────────────────────────────────────────────────",
  " Bash command",
  "",
  "   Remove-Item -Recurse dist",
  "",
  " Do you want to proceed?",
  " ❯ 1. Yes   ",
  "   2. No",
  "",
  " Esc to cancel",
];

describe("parsePromptOptions", () => {
  it("reads a three-option dialog with a wrapped label", () => {
    expect(parsePromptOptions(THREE_OPTIONS)).toEqual([
      { number: "1", label: "Yes" },
      { number: "2", label: "Yes, and don't ask again for npm test commands in C:\\src\\orders-service" },
      { number: "3", label: "No, and tell Claude what to do differently (esc)" },
    ]);
  });

  it("reads a Yes/No dialog without a box (footer is not part of a label)", () => {
    expect(parsePromptOptions(YES_NO)).toEqual([
      { number: "1", label: "Yes" },
      { number: "2", label: "No" },
    ]);
  });

  it("accepts > as the cursor", () => {
    expect(parsePromptOptions(["> 1. Yes", "  2. No"])).toHaveLength(2);
  });

  it("finds no dialog in plain output or a numbered list without a cursor", () => {
    expect(parsePromptOptions([])).toEqual([]);
    expect(parsePromptOptions(["● Done.", "", "1. Added the migration", "2. Updated the tests", "> "])).toEqual([]);
  });

  it("takes the last dialog on the screen", () => {
    const rows = [...THREE_OPTIONS, "● Ran tests", ...YES_NO];
    expect(parsePromptOptions(rows).map((o) => o.label)).toEqual(["Yes", "No"]);
  });
});

describe("screenPermissionKeys", () => {
  const claude = { allowOnce: "1", alwaysAllow: "2", deny: "Esc" };
  const letters = { allowOnce: "y", alwaysAllow: "p", deny: "Esc" };
  const codex = { allowOnce: "1", alwaysAllow: "2", deny: "Esc" };

  it("offers always with the screen's option and text", () => {
    const keys = screenPermissionKeys(claude, parsePromptOptions(THREE_OPTIONS), true);
    expect(keys).toEqual({
      allowOnce: "1",
      alwaysAllow: "2",
      alwaysLabel: "Yes, and don't ask again for npm test commands in C:\\src\\orders-service",
      deny: "Esc",
    });
  });

  it("drops always on a Yes/No dialog (2 = No)", () => {
    expect(screenPermissionKeys(claude, parsePromptOptions(YES_NO), true)).toEqual({ allowOnce: "1", deny: "Esc" });
  });

  it("strict agents drop always without a dialog; others keep their keys", () => {
    expect(screenPermissionKeys(claude, [], true)).toEqual({ allowOnce: "1", deny: "Esc" });
    expect(screenPermissionKeys(letters, [], false)).toEqual(letters);
  });

  it("keeps a letter key but takes the label when the dialog has a second yes", () => {
    const options = [
      { number: "1", label: "Yes, proceed (y)" },
      { number: "2", label: "Yes, and don't ask again for this command (p)" },
      { number: "3", label: "No (esc)" },
    ];
    expect(screenPermissionKeys(letters, options, false)?.alwaysAllow).toBe("p");
    expect(screenPermissionKeys(letters, options.filter((o) => o.number !== "2"), false)?.alwaysAllow).toBeUndefined();
  });

  it("uses the option's own number when it is not 2", () => {
    const options = [
      { number: "1", label: "Yes" },
      { number: "2", label: "No" },
      { number: "3", label: "Yes, allow all edits during this session (shift+tab)" },
    ];
    expect(screenPermissionKeys(claude, options, true)?.alwaysAllow).toBe("3");
  });

  it("answers Codex's MCP approval form by number (it has no letter keys)", () => {
    // Codex 0.174, Mac, 2026-12-10: digits pick and submit; `y` and `p` do nothing in this form.
    const rows = [
      "  Field 1/1",
      '  Allow GitHub to run tool "github.update_issue"?',
      "",
      "  issue_number: 15",
      "",
      "› 1. Allow                  Run the tool and continue",
      "  2. Allow for this session Run the tool and remember this choice for this session",
      "  3. Always allow           Run the tool and remember this choice for future tool calls",
      "  4. Cancel                 Cancel this tool call",
      "  enter to submit | esc to cancel",
    ];
    const options = parsePromptOptions(rows);
    expect(options.map((o) => o.label)).toEqual(["Allow", "Allow for this session", "Always allow", "Cancel"]);
    expect(screenPermissionKeys(codex, options, true)).toEqual({ allowOnce: "1", alwaysAllow: "2", alwaysLabel: "Allow for this session", deny: "Esc" });
  });

  it("gives Codex no always button on a dialog whose second option is a no", () => {
    const options = [
      { number: "1", label: "Yes, proceed (y)" },
      { number: "2", label: "No, and tell Codex what to do differently (esc)" },
    ];
    expect(screenPermissionKeys(codex, options, true)).toEqual({ allowOnce: "1", deny: "Esc" });
    expect(screenPermissionKeys(codex, [], true)).toEqual({ allowOnce: "1", deny: "Esc" });
  });

  it("passes null through", () => {
    expect(screenPermissionKeys(null, [], true)).toBeNull();
  });
});

// Invented screen in the shape Cursor CLI 2026.12.04 draws a shell approval (labels from its prompt code).
const CURSOR_SHELL = [
  "  $ npm test",
  "",
  "  → Run (once) (y)",
  "    Add Shell(npm) to allowlist? (tab)",
  "    Run Everything (shift+tab)",
  "    Skip & tell the agent what to do instead (esc or n)",
];

describe("parseHintOptions (Cursor)", () => {
  it("reads labels and keys of an unnumbered dialog", () => {
    expect(parseHintOptions(CURSOR_SHELL)).toEqual([
      { number: "1", label: "Run (once)", key: "y" },
      { number: "2", label: "Add Shell(npm) to allowlist?", key: "Tab" },
      { number: "3", label: "Run Everything", key: "Shift+Tab" },
      { number: "4", label: "Skip & tell the agent what to do instead", key: "Esc" },
    ]);
  });

  it("ignores a single parenthesised line and prefers a numbered dialog", () => {
    expect(parseHintOptions(["Done (y)", "other text"])).toEqual([]);
    expect(parseDialogOptions(THREE_OPTIONS).every((o) => o.key === undefined)).toBe(true);
    expect(parseDialogOptions(CURSOR_SHELL)).toHaveLength(4);
  });

  it("offers the allowlist option as the card's always button only when it is on screen", () => {
    const cursor = { allowOnce: "y", alwaysAllow: "Tab", deny: "Esc" };
    const keys = screenPermissionKeys(cursor, parseHintOptions(CURSOR_SHELL), true);
    expect(keys).toEqual({ allowOnce: "y", deny: "Esc", alwaysAllow: "Tab", alwaysLabel: "Add Shell(npm) to allowlist?" });
    const noAllowlist = CURSOR_SHELL.filter((r) => !r.includes("allowlist"));
    expect(screenPermissionKeys(cursor, parseHintOptions(noAllowlist), true)?.alwaysAllow).toBeUndefined();
    expect(screenPermissionKeys(cursor, [], true)?.alwaysAllow).toBeUndefined();
  });
});

describe("shortAlwaysLabel", () => {
  it("drops the yes prefix and key hints and shortens", () => {
    expect(shortAlwaysLabel("Yes, allow all edits during this session (shift+tab)")).toBe("Allow all edits during this session");
    const long = shortAlwaysLabel("Yes, and don't ask again for npm test commands in C:\\src\\orders-service");
    expect(long.endsWith("…")).toBe(true);
    expect(long.length).toBeLessThanOrEqual(44);
    expect(long.startsWith("Don't ask again")).toBe(true);
  });
});
