import { describe, expect, it } from "vitest";
import type { ResolvedLink } from "../../lib/ipc";
import { collectCandidates, resolveTerminalFiles } from "./terminalFiles";

describe("collectCandidates", () => {
  it("lists distinct candidates newest first", () => {
    const lines = ["Read src/a.ts and src/b.ts", "Edited src/c.ts:4", "Read src/a.ts again"];
    expect(collectCandidates(lines)).toEqual(["src/a.ts", "src/c.ts:4", "src/b.ts"]);
  });

  it("skips URLs and stops at the limit", () => {
    const lines = ["see https://example.com/x/y.html", "src/a.ts src/b.ts src/c.ts"];
    expect(collectCandidates(lines, 2)).toEqual(["src/c.ts", "src/b.ts"]);
  });

  it("returns nothing for output without paths", () => {
    expect(collectCandidates(["PS C:> npm test", "42 passed", ""])).toEqual([]);
  });
});

describe("resolveTerminalFiles", () => {
  const table: Record<string, ResolvedLink | null> = {
    "src/a.ts": { rel: "src/a.ts", line: null, column: null },
    "./src/a.ts:12:3": { rel: "src/a.ts", line: 12, column: 3 },
    "src/b.ts:7": { rel: "src/b.ts", line: 7, column: null },
    "src/gone.ts": null,
  };
  const resolve = (c: string) => (c === "boom/x.ts" ? Promise.reject(new Error("ipc")) : Promise.resolve(table[c] ?? null));

  it("keeps existing files once, in newest-mention order, with the newest known line", async () => {
    const files = await resolveTerminalFiles(["src/a.ts", "src/gone.ts", "src/b.ts:7", "./src/a.ts:12:3", "boom/x.ts"], resolve);
    expect(files).toEqual([
      { rel: "src/a.ts", line: 12, column: 3 },
      { rel: "src/b.ts", line: 7, column: null },
    ]);
  });
});
