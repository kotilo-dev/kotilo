import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingPermission } from "../../lib/hubTypes";
import { PermissionActions, type PermissionActionsProps } from "./PermissionActions";

const base: PendingPermission = { tool: "Bash", command: "git push --force", path: null, risk: "gitPush", since: "2026-10-04T10:00:00Z" };
const watch = { id: "builtin.force-push", name: "Force push (hub)" };
const keys = { allowOnce: "1", deny: "Esc" };
const onDecide = vi.fn();
const onAnswerInTerminal = vi.fn();

function show(permission: Partial<PendingPermission> = {}, props: Partial<PermissionActionsProps> = {}) {
  render(
    <PermissionActions
      permission={{ ...base, ...permission }}
      keys={keys}
      directory="C:/src/app"
      focus="none"
      shortcuts
      onDecide={onDecide}
      onAnswerInTerminal={onAnswerInTerminal}
      {...props}
    />,
  );
}
const button = (name: RegExp) => screen.getByRole("button", { name });

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("PermissionActions", () => {
  it("shows the command, the risk tag and no rule badge without a watch hit", () => {
    show();
    expect(screen.getByTestId("permission-subject")).toHaveTextContent("$ git push --force");
    expect(screen.getByText("Pushes to a remote")).toBeInTheDocument();
    expect(screen.queryByTestId("permission-watch-rule")).toBeNull();
  });

  it.each([
    [watch, "Rule: Force push"],
    [{ id: "user.prod-host", name: "Prod host" }, "Rule: Prod host"],
    [{ id: "builtin.brand-new", name: "Brand new" }, "Rule: Brand new"],
  ])("names the watch rule %j next to the risk tag", (hit, text) => {
    show({ watch: hit });
    expect(screen.getByTestId("permission-watch-rule")).toHaveTextContent(text);
    expect(screen.getByText("Pushes to a remote")).toBeInTheDocument();
  });

  it("Enter allows and Esc denies inside the card", () => {
    show();
    fireEvent.keyDown(screen.getByTestId("permission-subject"), { key: "Enter" });
    expect(onDecide).toHaveBeenLastCalledWith("allow", "1");
    fireEvent.keyDown(screen.getByTestId("permission-subject"), { key: "Escape" });
    expect(onDecide).toHaveBeenLastCalledWith("deny", "Esc");
  });

  it("the risk tag alone keeps Enter on (D-095)", () => {
    show({}, { focus: "open" });
    expect(button(/^Allow/)).toHaveFocus();
    expect(button(/^Allow/)).toHaveTextContent("Enter");
  });

  it("a watch rule hit turns Enter off everywhere; a click still allows", () => {
    show({ watch }, { focus: "open" });
    expect(button(/^Allow/)).not.toHaveFocus();
    expect(button(/^Details/)).toHaveFocus();
    expect(button(/^Allow/)).not.toHaveTextContent("Enter");
    vi.useFakeTimers({ now: Date.now() + 1000 });
    fireEvent.keyDown(screen.getByTestId("permission-subject"), { key: "Enter" });
    // Not prevented = the browser would click the button.
    expect(fireEvent.keyDown(button(/^Allow/), { key: "Enter" })).toBe(false);
    expect(onDecide).not.toHaveBeenCalled();
    fireEvent.click(button(/^Allow/));
    expect(onDecide).toHaveBeenCalledWith("allow", "1");
  });

  it("ignores keys typed just before it took focus, and held keys", () => {
    vi.useFakeTimers(); // the 400 ms grace must not depend on how fast the test runs
    show({}, { focus: "open" });
    expect(fireEvent.keyDown(button(/^Allow/), { key: "Enter" })).toBe(false);
    expect(fireEvent.keyDown(button(/^Allow/), { key: "Escape" })).toBe(false);
    vi.useFakeTimers({ now: Date.now() + 1000 });
    expect(fireEvent.keyDown(button(/^Allow/), { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(button(/^Allow/), { key: "Enter" })).toBe(true);
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("free focus never leaves a terminal or a text field", () => {
    const terminal = document.createElement("textarea");
    document.body.appendChild(terminal);
    terminal.focus();
    show({}, { focus: "free" });
    expect(terminal).toHaveFocus();
    terminal.remove();
  });

  it("free focus takes Allow when nothing is focused", () => {
    show({}, { focus: "free" });
    expect(button(/^Allow/)).toHaveFocus();
  });

  it("Details shows directory, rule state and the agent's own always option", () => {
    show({}, { keys: { ...keys, alwaysAllow: "2", alwaysLabel: "Yes, and don't ask again for git push" } });
    expect(screen.queryByText("C:/src/app")).toBeNull();
    expect(screen.queryByRole("button", { name: /ask again/ })).toBeNull();
    fireEvent.click(button(/^Details/));
    expect(screen.getByText("C:/src/app")).toBeInTheDocument();
    expect(screen.getByText("No rule matched")).toBeInTheDocument();
    fireEvent.click(button(/^Don't ask again for git push/));
    expect(onDecide).toHaveBeenCalledWith("always", "2");
  });

  it("a request without details focuses Answer in terminal and has no Enter or Esc", () => {
    show({ tool: null, command: null, risk: null }, { focus: "open" });
    expect(button(/^Answer in terminal/)).toHaveFocus();
    vi.useFakeTimers({ now: Date.now() + 1000 });
    const text = screen.getByText("Read the prompt in the terminal before you answer.");
    fireEvent.keyDown(text, { key: "Enter" });
    fireEvent.keyDown(text, { key: "Escape" });
    expect(onDecide).not.toHaveBeenCalled();
  });
});
