import { beforeEach, describe, expect, it, vi } from "vitest";

const ipc = vi.hoisted(() => ({ paneSendKeys: vi.fn() }));
vi.mock("../lib/ipc", () => ipc);

import { answerPermission, usePermissionAnswerStore } from "./permissionAnswerStore";

const request = { paneId: "p1", requestKey: "claude-code:s1:t0", since: Date.now() - 5000 };
const status = () => usePermissionAnswerStore.getState().answers[request.requestKey]?.status;

beforeEach(() => {
  ipc.paneSendKeys.mockReset().mockResolvedValue(undefined);
  usePermissionAnswerStore.setState({ answers: {} });
});

describe("answerPermission", () => {
  it("sends one answer per request, whichever surface comes second", () => {
    expect(answerPermission(request, "allow", "1", "desktop")).toBe(true);
    expect(answerPermission(request, "deny", "Esc", "deck")).toBe(false);
    expect(ipc.paneSendKeys).toHaveBeenCalledExactlyOnceWith("p1", "1");
    expect(usePermissionAnswerStore.getState().answers[request.requestKey]).toMatchObject({ decision: "allow", by: "desktop" });
  });

  it("refuses the same prompt under another key, but not a newer prompt or another pane", () => {
    answerPermission(request, "allow", "1", "deck");
    expect(answerPermission({ ...request, requestKey: "claude-code:p1:123" }, "allow", "1", "desktop")).toBe(false);
    expect(answerPermission({ ...request, requestKey: "next", since: Date.now() + 1 }, "allow", "1", "desktop")).toBe(true);
    expect(answerPermission({ ...request, paneId: "p2", requestKey: "other" }, "allow", "1", "desktop")).toBe(true);
  });

  it("a rejected answer stays final; one that never reached the pane can be repeated", async () => {
    answerPermission(request, "allow", "1", "desktop");
    usePermissionAnswerStore.getState().setStatus(request.requestKey, "rejected");
    expect(answerPermission(request, "allow", "1", "desktop")).toBe(false);

    usePermissionAnswerStore.setState({ answers: {} });
    ipc.paneSendKeys.mockRejectedValueOnce(new Error("no pane"));
    answerPermission(request, "allow", "1", "desktop");
    await vi.waitFor(() => expect(status()).toBe("failed"));
    expect(answerPermission(request, "allow", "1", "desktop")).toBe(true);
    expect(status()).toBe("sent");
  });
});
