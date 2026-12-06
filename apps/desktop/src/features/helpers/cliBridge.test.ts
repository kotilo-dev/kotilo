import { beforeEach, describe, expect, it, vi } from "vitest";

const closeTab = vi.fn(async () => {});
const cliReply = vi.fn(async (_r: unknown) => true);
let pane: string | undefined;
let startError: Error | null = null;
const listeners = new Set<() => void>();
const state = {
  profiles: [],
  byWorkspace: {} as Record<string, { tabs: { id: string; paneId?: string; status?: string }[] }>,
  findTabByPaneId: () => ({ workspaceId: "ws", tab: { id: "caller", cwdRel: "" } }),
  newTerminal: () => {
    state.byWorkspace = { ws: { tabs: [{ id: "helper", paneId: pane }] } };
    return "helper";
  },
  start: async () => {
    if (startError) throw startError;
  },
  closeTab,
};

vi.mock("../../lib/ipc", () => ({ cliReply: (r: unknown) => cliReply(r), onCliRequest: vi.fn() }));
vi.mock("../../stores/terminalStore", () => ({
  useTerminalStore: Object.assign(() => state, {
    getState: () => state,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  }),
}));
vi.mock("../../stores/definitionsStore", () => ({
  useDefinitionsStore: { getState: () => ({ definitions: [{ id: "codex", launch: { command: "codex" } }], installed: null }) },
}));
vi.mock("../../stores/settingsStore", () => ({
  useSettingsStore: { getState: () => ({ settings: { terminal: { defaultShell: "" } } }) },
}));
vi.mock("../agents/launchOptions", () => ({ commandLine: () => "codex" }));
vi.mock("../composer/sendToPane", () => ({ sendToPane: vi.fn() }));
vi.mock("../terminal/defaultShell", () => ({ resolveDefaultProfileId: () => undefined }));
vi.mock("../terminal/terminalRegistry", () => ({
  bracketedPasteMode: vi.fn(),
  getOrCreateEntry: vi.fn(),
  readBufferTail: vi.fn(() => []),
  resizeTerminal: vi.fn(),
  terminalSize: () => null,
}));

const { handleCliRequest } = await import("./cliBridge");
const run = { id: "r1", kind: "run", callerPaneId: "p0", agentId: "codex", name: "h" } as never;

describe("cliBridge run", () => {
  beforeEach(() => {
    closeTab.mockClear();
    cliReply.mockReset().mockResolvedValue(true);
    pane = "pane-1";
    startError = null;
  });

  it("keeps the helper tab when the reply is delivered", async () => {
    await handleCliRequest(run);
    expect(cliReply).toHaveBeenCalledWith(expect.objectContaining({ ok: true, paneId: "pane-1" }));
    expect(closeTab).not.toHaveBeenCalled();
  });

  it("closes the new tab when the start fails", async () => {
    startError = new Error("boom");
    await handleCliRequest(run);
    expect(closeTab).toHaveBeenCalledWith("ws", "helper");
    expect(cliReply).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
  });

  it("closes the tab of a successful run whose reply Rust no longer awaits", async () => {
    cliReply.mockResolvedValue(false);
    await handleCliRequest(run);
    expect(closeTab).toHaveBeenCalledWith("ws", "helper");
  });
});
