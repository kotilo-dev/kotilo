import { beforeEach, expect, it, vi } from "vitest";

const ipc = vi.hoisted(() => ({ fsResolveLink: vi.fn(), onFsChanged: vi.fn(() => Promise.resolve(() => {})) }));
vi.mock("../../lib/ipc", () => ipc);

import { resolveLinkCached } from "./linkResolve";

beforeEach(() => ipc.fsResolveLink.mockReset().mockResolvedValue(null));

it("asks again for a missing absolute path, which may be written later outside the workspace", async () => {
  for (const path of ["C:\\Users\\a\\plan.md", "/home/a/plan.md", "~/.claude/plans/a.md"]) {
    ipc.fsResolveLink.mockClear();
    await resolveLinkCached("w", "", path);
    await resolveLinkCached("w", "", path);
    expect(ipc.fsResolveLink, path).toHaveBeenCalledTimes(2);
  }
});

it("caches a missing relative path and every found file", async () => {
  await resolveLinkCached("w", "", "src/none.ts");
  await resolveLinkCached("w", "", "src/none.ts");
  expect(ipc.fsResolveLink).toHaveBeenCalledTimes(1);
  ipc.fsResolveLink.mockResolvedValue({ rel: "", line: null, column: null, outside: "C:\\n.md" });
  await resolveLinkCached("w", "", "C:\\n.md");
  await resolveLinkCached("w", "", "C:\\n.md");
  expect(ipc.fsResolveLink).toHaveBeenCalledTimes(2);
});
