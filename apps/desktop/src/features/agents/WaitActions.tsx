/**
 * How the user answers a waiting pane, for the inbox row and the Overview card: Allow / Deny,
 * what became of the answer, or the way to the terminal for a question. Null when nothing waits.
 */
import { useStrings } from "../../app/i18n";
import type { Agent } from "../../lib/ipc";
import { answerPermission } from "../../stores/permissionAnswerStore";
import { navigateToAgent } from "./navigate";
import { PermissionActions, PermissionAnswerNote } from "./PermissionActions";
import { requestRef, useRequestKeys, type PaneRequest } from "./paneRequest";

export interface WaitActionsProps {
  agent: Agent;
  request: PaneRequest;
  tabId: string | undefined;
  directory: string | null;
  focus: "none" | "free";
  shortcuts: boolean;
}

export function hasWaitActions(request: PaneRequest): boolean {
  return (request.pending !== null && (request.open || request.answer?.status !== "confirmed")) || request.visual === "input";
}

export function WaitActions({ agent, request, tabId, directory, focus, shortcuts }: WaitActionsProps) {
  const strings = useStrings();
  const keys = useRequestKeys(tabId, request);
  const goToTerminal = () => navigateToAgent(agent, { ack: true });
  const { pending, answer } = request;
  if (pending && request.open) {
    return (
      <PermissionActions
        key={pending.requestKey}
        permission={pending.permission}
        keys={keys}
        directory={directory}
        focus={focus}
        shortcuts={shortcuts}
        failed={answer?.status === "failed"}
        onDecide={(decision, keyName) => void answerPermission(requestRef(agent.paneId, pending), decision, keyName, "desktop")}
        onAnswerInTerminal={goToTerminal}
      />
    );
  }
  if (answer && answer.status !== "confirmed") return <PermissionAnswerNote answer={answer} onGoToTerminal={goToTerminal} />;
  if (request.visual !== "input") return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-small">
      <span className="min-w-0 flex-1 text-text-2">{strings.permission.asksQuestion}</span>
      <button
        type="button"
        data-inbox-focus
        onClick={goToTerminal}
        className="h-[30px] rounded-button border border-border bg-surface-5 px-2.5 font-medium text-text"
      >
        {strings.permission.answerInTerminal}
      </button>
    </div>
  );
}
