/**
 * The composer's send sequence, shared with the helper CLI bridge: the message as a (bracketed)
 * paste, a short pause, then Enter on its own.
 */
import { ptyWrite } from "../../lib/ipc";
import { pastePayload } from "./composerLogic";

/** Pause between the paste and Enter, so TUIs that time paste bursts see Enter on its own. */
export const ENTER_DELAY_MS = 40;

export async function sendToPane(paneId: string, body: string, bracketed: boolean): Promise<void> {
  await ptyWrite(paneId, pastePayload(body, bracketed));
  await new Promise((resolve) => setTimeout(resolve, ENTER_DELAY_MS));
  await ptyWrite(paneId, "\r");
}
