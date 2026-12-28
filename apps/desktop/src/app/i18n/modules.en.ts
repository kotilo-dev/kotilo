/** Settings → Modules (D-099). Part of `en` as `modules`; `modules.tr.ts` has the same shape. */
import { APP_NAME } from "../constants";

export const modulesEn = {
  intro: `${APP_NAME}'s core is agents, permissions and files. Everything here is optional: a module that is off has no page, no shortcut and no background work.`,
  note: "Turning a module off keeps its data. Existing installs keep the modules they already use.",
  on: "On",
  off: "Off",
  options: "Options",
  optionsOf: (name: string) => `Options: ${name}`,
  names: {
    tasks: "Personal tasks",
    dictation: "Dictation",
    docs: "Docs check",
    assistant: "Assistant",
    mascot: "Mascot",
    deck: "Kotilo Deck and Pomodoro",
  },
  descriptions: {
    tasks: "A task list with priorities and deadlines.",
    dictation: "Talk instead of typing, in the composer or in any app.",
    docs: "Flags documentation that has drifted from the code.",
    assistant: "A small general chat window for quick questions.",
    mascot: "The desktop snail that reacts to agent activity.",
    deck: "Connects the Deck companion app and shows the focus timer.",
  },
  adds: {
    tasks: "Adds the Tasks page",
    dictation: "Adds the Dictation page",
    docs: "File tree badges and the Docs tab",
    assistant: "Separate window",
    mascot: "Separate window",
    deck: "Turn this on if you installed Kotilo Deck",
  },
  getDeck: "Get Kotilo Deck",
  summary: {
    title: "Navigation with these modules",
    core: "Core",
    module: "Module",
    shortcuts: "Global shortcuts:",
    noShortcuts: "none",
  },
};
