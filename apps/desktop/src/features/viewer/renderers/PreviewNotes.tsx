/**
 * A note for the agent on text selected in the Markdown preview (D-066 notes). It goes to the
 * review notes in memory; the message box of an agent offers to insert it.
 */
import { useEffect, useState, type RefObject } from "react";
import { useStrings } from "../../../app/strings";
import { useToastStore } from "../../../stores/toastStore";
import { NoteEditor } from "../../review/NoteEditor";
import { lineLabel, linesOf } from "../../review/reviewNotes";
import { useReviewStore } from "../../review/reviewStore";

interface Picked {
  selection: string;
  startLine: number;
  endLine: number;
  /** Place of the button inside the preview, in px. */
  top: number;
  left: number;
}

function linesAround(node: Node): [number, number] | null {
  const el = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-line]");
  return el ? [Number(el.dataset.line), Number(el.dataset.lineEnd)] : null;
}

const EDITOR_WIDTH_PX = 320;

function readSelection(root: HTMLElement, scroll: HTMLElement): Picked | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const selection = sel.toString().trim();
  if (selection === "" || !scroll.contains(range.commonAncestorContainer)) return null;
  const from = linesAround(range.startContainer);
  const to = linesAround(range.endContainer);
  if (!from || !to) return null;
  // A triple click ends at the very start of the next block, which is not part of the selection.
  const endLine = range.endOffset === 0 && to[0] > from[1] ? from[1] : to[1];
  const box = root.getBoundingClientRect();
  const rects = range.getClientRects();
  const last = rects[rects.length - 1] ?? range.getBoundingClientRect();
  return {
    selection,
    startLine: from[0],
    endLine: Math.max(from[0], endLine),
    top: Math.min(Math.max(last.bottom - box.top + 6, 8), Math.max(8, box.height - 44)),
    left: Math.min(Math.max(last.left - box.left, 8), Math.max(8, box.width - EDITOR_WIDTH_PX - 8)),
  };
}

export function PreviewNotes({ workspaceId, rel, text, rootRef, scrollRef }: { workspaceId: string; rel: string; text: string; rootRef: RefObject<HTMLDivElement>; scrollRef: RefObject<HTMLDivElement> }) {
  const strings = useStrings();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    useReviewStore.getState().reanchorFile(workspaceId, rel, linesOf(text));
  }, [workspaceId, rel, text]);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll || writing) return;
    const read = () => {
      if (rootRef.current) setPicked(readSelection(rootRef.current, scroll));
    };
    // The browser clears a selection after `mouseup` when the click lands on it.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(read, 0);
    };
    const gone = () => {
      if (window.getSelection()?.isCollapsed !== false) setPicked(null);
    };
    scroll.addEventListener("scroll", read);
    window.addEventListener("mouseup", later);
    window.addEventListener("keyup", later);
    document.addEventListener("selectionchange", gone);
    return () => {
      // A read still waiting would close the note box: focusing the box drops the selection.
      clearTimeout(timer);
      scroll.removeEventListener("scroll", read);
      window.removeEventListener("mouseup", later);
      window.removeEventListener("keyup", later);
      document.removeEventListener("selectionchange", gone);
    };
  }, [rootRef, scrollRef, writing]);

  if (!picked) return null;
  const close = () => {
    setWriting(false);
    setPicked(null);
  };
  if (!writing) {
    return (
      <button
        type="button"
        // Keep the selection while the button is pressed.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setWriting(true)}
        style={{ top: picked.top, left: picked.left }}
        className="absolute z-20 rounded-button bg-accent px-3 py-1.5 text-small font-semibold text-on-accent shadow-float"
      >
        {strings.review.addForAgent}
      </button>
    );
  }
  return (
    <div className="absolute inset-x-2 bottom-2 z-20 shadow-float">
      <NoteEditor
        label={strings.review.lines(lineLabel(picked))}
        quote={picked.selection}
        initial=""
        onCancel={close}
        onSave={(note) => {
          if (note.trim() !== "") {
            useReviewStore.getState().add(workspaceId, rel, linesOf(text), picked.startLine, picked.endLine, note.trim(), picked.selection);
            useToastStore.getState().show(strings.review.added);
          }
          close();
        }}
      />
    </div>
  );
}
