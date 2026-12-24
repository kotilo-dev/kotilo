/** The box a review note is written in: Enter saves, Shift+Enter breaks the line, Esc cancels. */
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useStrings } from "../../app/i18n";

export function NoteEditor({ label, quote, initial, onSave, onCancel }: { label: string; quote?: string; initial: string; onSave: (text: string) => void; onCancel: () => void }) {
  const strings = useStrings();
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSave(text);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };
  return (
    <div className="review-card mx-2 my-1 flex flex-col gap-1.5 rounded-card border border-accent bg-surface-2 p-2 font-ui" data-testid="review-note-editor">
      <span className="text-label text-muted">{label}</span>
      {quote && <span className="line-clamp-2 border-l-2 border-border pl-2 text-small text-muted">{quote}</span>}
      <textarea
        ref={ref}
        value={text}
        rows={2}
        aria-label={strings.review.addNote}
        placeholder={strings.review.placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        className="w-full resize-y rounded-control border border-border bg-surface-3 px-2 py-1.5 text-ui text-text outline-none focus-visible:outline-2 focus-visible:outline-accent"
      />
      <div className="flex justify-end gap-1.5">
        <button type="button" className="header-btn" onClick={onCancel}>
          {strings.review.cancel}
        </button>
        <button type="button" className="header-btn border-accent text-accent" onClick={() => onSave(text)}>
          {strings.review.save}
        </button>
      </div>
    </div>
  );
}
