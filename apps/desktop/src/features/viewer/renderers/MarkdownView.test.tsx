import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./TextEditor", () => ({ TextEditor: () => <div data-testid="editor" /> }));

import { useDocumentStore, type Doc } from "../../../stores/documentStore";
import { useViewerUi } from "../viewerUi";
import { MarkdownView } from "./MarkdownView";

function show(text: string, mode: "preview" | "split" = "preview") {
  const doc: Doc = { status: "ready", text, savedText: text, encoding: "utf8", eol: "lf", mixedEol: false, hash: "h", readOnly: false, readOnlyReason: null, dirty: false, external: null };
  useDocumentStore.setState({ docs: { "w1\0a.md": doc } });
  return render(<MarkdownView workspaceId="w1" rel="a.md" mode={mode} />);
}

beforeEach(() => useViewerUi.setState({ outline: null, outlineShown: false }));

describe("Markdown preview", () => {
  it("draws GitHub alerts without their marker and leaves ordinary quotes alone", () => {
    const { container } = show("> [!WARNING]\n> Mind the **gap**.\n\n> [!NOTE] same line\n\n> plain");
    const alert = screen.getByRole("note");
    expect(alert).toHaveAttribute("data-alert", "warning");
    expect(alert).toHaveTextContent(/^Warning\s*Mind the gap\.$/);
    expect(container.querySelectorAll("blockquote")).toHaveLength(2);
  });

  it("draws a mermaid block as an image and shows the source of an invalid one", async () => {
    const { container } = show("```mermaid\nflowchart LR\n  A --> B\n```\n\n```mermaid\nnot a diagram\n```");
    await waitFor(() => expect(container.querySelector("[data-testid=mermaid] img")).not.toBeNull(), { timeout: 10_000 });
    expect(container.querySelector("[data-testid=mermaid] img")!.getAttribute("src")).toMatch(/^data:image\/svg\+xml/);
    expect(container.querySelector("svg")).toBeNull();
    expect(await screen.findByText("This diagram can't be drawn; its source is shown.")).toBeInTheDocument();
    expect(screen.getByText("not a diagram")).toBeInTheDocument();
  }, 20_000);

  it("knows the source lines of its blocks", () => {
    const { container } = show("# Title\n\nfirst\nsecond\n\nthird");
    expect(container.querySelector("h1")).toHaveAttribute("data-line", "1");
    const p = container.querySelector("p")!;
    expect([p.dataset.line, p.dataset.lineEnd]).toEqual(["3", "4"]);
  });

  it("shows the outline when asked for, never in Split", async () => {
    useViewerUi.setState({ outline: true });
    const first = show("# One\n\n## Two");
    expect(await screen.findByRole("navigation", { name: "Outline" })).toHaveTextContent("OutlineOneTwo");
    first.unmount();
    show("# One\n\n## Two", "split");
    expect(screen.queryByRole("navigation", { name: "Outline" })).toBeNull();
  });
});
