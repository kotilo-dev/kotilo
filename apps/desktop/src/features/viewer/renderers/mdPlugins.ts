/** Small Markdown tree plugins of the preview: GitHub alerts and source line numbers. */
import type { Element, Root as HastRoot } from "hast";
import type { Blockquote, Root as MdastRoot } from "mdast";

export type AlertKind = "note" | "tip" | "important" | "warning" | "caution";

const ALERT_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i;

interface TreeNode {
  type: string;
  children?: TreeNode[];
}

function walk(node: TreeNode, visit: (node: TreeNode) => void): void {
  visit(node);
  node.children?.forEach((child) => walk(child, visit));
}

function markAlert(quote: Blockquote): void {
  const first = quote.children[0];
  const text = first?.type === "paragraph" ? first.children[0] : undefined;
  if (first?.type !== "paragraph" || text?.type !== "text") return;
  const match = ALERT_RE.exec(text.value);
  if (!match) return;
  // "[!NOTE] text" on one line is an ordinary quote on GitHub too: only a line of its own counts.
  if (match[0].endsWith("]") && first.children.length > 1 && first.children[1]!.type !== "break") return;
  text.value = text.value.slice(match[0].length);
  if (text.value === "") first.children.shift();
  if (first.children[0]?.type === "break") first.children.shift();
  if (first.children.length === 0) quote.children.shift();
  quote.data = { ...quote.data, hProperties: { dataAlert: match[1]!.toLowerCase() } };
}

/** `> [!NOTE]` quotes get `data-alert="note"` and lose the marker line. */
export function remarkAlerts() {
  return (tree: MdastRoot) => {
    walk(tree as TreeNode, (node) => {
      if (node.type === "blockquote") markAlert(node as unknown as Blockquote);
    });
  };
}

/** Every element knows its source lines (`data-line`, `data-line-end`), so a selection can be quoted by line. */
export function rehypeSourceLines() {
  return (tree: HastRoot) => {
    walk(tree as TreeNode, (node) => {
      const el = node as unknown as Element;
      if (el.type !== "element" || !el.position) return;
      el.properties = { ...el.properties, dataLine: el.position.start.line, dataLineEnd: el.position.end.line };
    });
  };
}
