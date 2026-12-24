/**
 * DESIGN_SYSTEM §7.5 permission actions, shared by the inbox row, the Overview card and the pane header's
 * popover: the command, Allow / Deny, and Details (full command, directory, watch rule, the
 * agent's own "always" option). Never placed over a terminal by itself (D-094). Buttons send the
 * agent's own prompt keys (D-016). A request without details (a prompt found on screen, or a hook
 * without a tool) cannot tell what it answers: it has no Enter/Esc shortcuts and is not focused
 * on Allow. A watch rule hit turns Enter off for Allow (D-095); the risk tag is only a label.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useStrings } from "../../app/i18n";
import type { PendingPermission } from "../../lib/hubTypes";
import type { AnswerDecision, PermissionAnswer } from "../../stores/permissionAnswerStore";
import { watchHitName } from "../settings/watchRules";
import type { PermissionKeys } from "./permissionKeys";
import { shortAlwaysLabel } from "./promptOptions";

/** Keys right after the card took focus were typed before it appeared. */
const FOCUS_GRACE_MS = 400;

export interface PermissionActionsProps {
  permission: PendingPermission;
  /** Null when the agent's prompt keys aren't verified: only "Answer in terminal" is offered. */
  keys: PermissionKeys | null;
  /** Directory the agent works in, for Details. */
  directory: string | null;
  /**
   * `free`: take focus only when nothing has it, so a terminal, composer or editor keeps it.
   * `open`: the user just opened this surface.
   */
  focus: "none" | "free" | "open";
  /** Enter allows and Esc denies anywhere in the card. Off in the popover, where Esc closes. */
  shortcuts: boolean;
  /** The last try did not reach the pane. */
  failed?: boolean;
  onDecide: (decision: AnswerDecision, keyName: string) => void;
  onAnswerInTerminal: () => void;
}

const SMALL_BUTTON = "flex h-[30px] shrink-0 items-center gap-1.5 rounded-button border px-2.5 text-small font-medium";
const SECONDARY = "border-border bg-surface-5 text-text";

export function PermissionActions(p: PermissionActionsProps) {
  const s = useStrings();
  const cardRef = useRef<HTMLDivElement>(null);
  const allowRef = useRef<HTMLButtonElement>(null);
  const safeRef = useRef<HTMLButtonElement>(null);
  const focusedAt = useRef(0);
  const [details, setDetails] = useState(false);

  const { command, path, tool } = p.permission;
  const subject = command ?? path ?? tool;
  const detailless = !subject;
  const risk = p.permission.risk && p.permission.risk !== "other" ? s.permission.risk[p.permission.risk] : null;
  const rule = p.permission.watch ? watchHitName(p.permission.watch, s.watch) : null;
  const enterAllows = p.keys !== null && !detailless && rule === null;

  useEffect(() => {
    if (p.focus === "none") return;
    const active = document.activeElement;
    if (p.focus === "free" && active && active !== document.body) return;
    (enterAllows ? allowRef.current : safeRef.current)?.focus();
    focusedAt.current = Date.now();
  }, [p.focus, enterAllows]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!["Enter", " ", "Escape"].includes(e.key)) return;
    const swallow = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    // A key already on its way elsewhere, or a held one, must not land on the new card.
    if (e.repeat || Date.now() - focusedAt.current < FOCUS_GRACE_MS) return swallow();
    if (e.key === "Escape") {
      if (!p.shortcuts || !p.keys || detailless) return;
      swallow();
      p.onDecide("deny", p.keys.deny);
      return;
    }
    if (e.key !== "Enter") return;
    // Space on a focused Allow still works: a deliberate key, unlike the Enter typed all day.
    const allows = e.target instanceof Element && e.target.closest("[data-allows]") !== null;
    if (allows && rule !== null) return swallow();
    // Enter on a button activates that button natively; elsewhere in the card it allows once.
    if (e.target instanceof HTMLButtonElement || !p.shortcuts) return;
    swallow();
    if (enterAllows && p.keys) p.onDecide("allow", p.keys.allowOnce);
  }

  const hint = (key: string) => <span className="font-mono text-label opacity-60">{key}</span>;

  return (
    <div ref={cardRef} role="region" aria-label={s.permission.region} tabIndex={-1} onKeyDown={onKeyDown} className="flex min-w-0 flex-col gap-2 outline-none">
      {p.failed && (
        <p role="alert" className="m-0 text-small text-blocked-ink">
          {s.permission.sendFailed}
        </p>
      )}
      {subject ? (
        <div
          data-testid="permission-subject"
          className={`rounded-control border border-border-subtle bg-terminal px-2.5 py-1.5 font-mono text-small text-text ${
            details ? "max-h-48 overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere]" : "truncate"
          }`}
        >
          {command && <span className="text-faint">$ </span>}
          {subject}
        </div>
      ) : (
        <p className="m-0 text-small text-text-2">{s.permission.readPromptInTerminal}</p>
      )}
      {(rule || risk) && (
        <div className="flex flex-wrap gap-1.5">
          {rule && (
            <span data-testid="permission-watch-rule" className="rounded-badge bg-blocked-bg px-2 py-0.5 text-meta font-semibold text-blocked-ink">
              {s.watch.ruleBadge(rule)}
            </span>
          )}
          {risk && (
            <span data-testid="permission-risk" className="rounded-badge bg-blocked-bg px-2 py-0.5 text-meta text-blocked-ink">
              {risk}
            </span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!detailless && (
          <button
            ref={enterAllows ? undefined : safeRef}
            data-inbox-focus={enterAllows ? undefined : ""}
            type="button"
            aria-expanded={details}
            onClick={() => setDetails((open) => !open)}
            className={`${SMALL_BUTTON} ${SECONDARY}`}
          >
            {s.permission.details}
          </button>
        )}
        {(!p.keys || detailless) && (
          <button ref={detailless ? safeRef : undefined} data-inbox-focus={detailless ? "" : undefined} type="button" onClick={p.onAnswerInTerminal} className={`${SMALL_BUTTON} ${SECONDARY}`}>
            {s.permission.answerInTerminal}
          </button>
        )}
        {p.keys && (
          <div className="ml-auto flex items-center gap-2">
            <button
              ref={allowRef}
              data-inbox-focus={enterAllows ? "" : undefined}
              type="button"
              data-allows
              onClick={() => p.onDecide("allow", p.keys!.allowOnce)}
              className={`${SMALL_BUTTON} ${enterAllows ? "border-transparent bg-text font-semibold text-bg" : SECONDARY}`}
            >
              {s.permission.allow}
              {p.shortcuts && enterAllows && hint(s.permission.keyEnter)}
            </button>
            <button
              type="button"
              onClick={() => p.onDecide("deny", p.keys!.deny)}
              className={`${SMALL_BUTTON} border-blocked/35 bg-transparent text-blocked-ink`}
            >
              {s.permission.deny}
              {p.shortcuts && enterAllows && hint(s.permission.keyEsc)}
            </button>
          </div>
        )}
      </div>
      {rule && p.keys && <p className="m-0 text-meta text-muted">{s.permission.watchNote(rule)}</p>}
      {details && (
        <dl className="m-0 flex flex-col gap-1.5 border-t border-border pt-2 text-small">
          {p.directory && (
            <Detail label={s.permission.directory}>
              <span className="font-mono [overflow-wrap:anywhere]">{p.directory}</span>
            </Detail>
          )}
          <Detail label={s.permission.watchRules}>{rule ?? s.permission.noRule}</Detail>
          {p.keys?.alwaysAllow && (
            <button
              type="button"
              data-allows
              title={p.keys.alwaysLabel}
              onClick={() => p.onDecide("always", p.keys!.alwaysAllow!)}
              className={`mt-1 min-h-[30px] rounded-button border px-2.5 py-1.5 text-small font-medium [overflow-wrap:anywhere] ${SECONDARY}`}
            >
              {p.keys.alwaysLabel ? shortAlwaysLabel(p.keys.alwaysLabel, Infinity) : s.permission.alwaysAllow}
            </button>
          )}
        </dl>
      )}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-meta text-muted">{label}</dt>
      <dd className="m-0 text-text">{children}</dd>
    </div>
  );
}

/** What became of an answer. A failed one is shown by the card itself, which can be used again. */
export function PermissionAnswerNote({ answer, onGoToTerminal }: { answer: PermissionAnswer; onGoToTerminal: () => void }) {
  const s = useStrings();
  if (answer.status === "rejected") {
    return (
      <div role="status" className="flex flex-wrap items-center gap-2 text-small">
        <span className="min-w-0 flex-1 text-blocked-ink">{s.permission.notAccepted}</span>
        <button type="button" onClick={onGoToTerminal} className={`${SMALL_BUTTON} ${SECONDARY}`}>
          {s.permission.goToTerminal}
        </button>
      </div>
    );
  }
  return (
    <div role="status" className="text-small text-muted">
      {s.permission.answer[answer.status === "confirmed" ? "confirmed" : "sent"][answer.decision]}
    </div>
  );
}
