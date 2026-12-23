/**
 * The pane header's answer popover (D-094): opened by a click on the "Needs permission" pill,
 * mainly for when the left column is hidden. It lies over the top of the terminal without
 * resizing it. Esc or a click elsewhere closes it; it never denies by closing.
 */
import { useEffect, useRef } from "react";
import { useStrings } from "../../app/i18n";
import { answerPermission } from "../../stores/permissionAnswerStore";
import { PermissionActions, PermissionAnswerNote } from "../agents/PermissionActions";
import { requestRef, useRequestKeys, type PaneRequest } from "../agents/paneRequest";
import { focusTerminal } from "../terminal/terminalRegistry";

export interface PermissionPopoverProps {
  tabId: string;
  request: PaneRequest;
  agentName: string;
  directory: string | null;
  onClose: () => void;
}

export function PermissionPopover({ tabId, request, agentName, directory, onClose }: PermissionPopoverProps) {
  const s = useStrings();
  const ref = useRef<HTMLDivElement>(null);
  const keys = useRequestKeys(tabId, request);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      // The pill toggles by itself.
      if (target && (ref.current?.contains(target) || target.closest("[data-permission-pill]"))) return;
      close.current();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, []);

  if (!request.pending) return null;
  const { permission } = request.pending;
  const title = permission.command
    ? s.permission.runCommand(agentName)
    : permission.path
      ? s.permission.editFile(agentName)
      : permission.tool
        ? s.permission.useTool(agentName, permission.tool)
        : s.permission.needsPermission(agentName);
  const toTerminal = () => {
    onClose();
    focusTerminal(tabId);
  };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        toTerminal();
      }}
      className="absolute right-3 top-2 z-10 flex max-h-[calc(100%-16px)] w-[min(380px,calc(100%-24px))] animate-rise flex-col gap-2.5 overflow-y-auto rounded-card border border-blocked/45 bg-surface-4 p-3 shadow-float"
    >
      <span className="text-ui font-semibold text-text">{title}</span>
      {request.open || !request.answer ? (
        <PermissionActions
          permission={permission}
          keys={keys}
          directory={directory}
          focus="open"
          shortcuts={false}
          failed={request.answer?.status === "failed"}
          onDecide={(decision, keyName) => {
            answerPermission(requestRef(request.paneId, request.pending!), decision, keyName, "desktop");
            focusTerminal(tabId);
          }}
          onAnswerInTerminal={toTerminal}
        />
      ) : (
        <PermissionAnswerNote answer={request.answer} onGoToTerminal={toTerminal} />
      )}
    </div>
  );
}
