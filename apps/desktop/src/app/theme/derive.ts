/**
 * UI tokens from a theme seed (D-057). A catalogue theme only names its background, text,
 * accent, four status hues and terminal colours; everything `index.css` defines for the app
 * chrome is derived here with the same structure as the Kotilo tokens:
 *
 * - three planes (D-100): ground (window, rails), panel (surface-2) and raised (surface-4), each at
 *   least `PLANE_CONTRAST` from the next one;
 * - dark: the ground is the theme background a quarter darker; panel and raised step from it
 *   toward the text colour, far enough that the terminal stays darker than its panel;
 * - light: the theme background is the panel colour; the ground and raised controls are darker
 *   steps toward the text colour (like Kotilo Light);
 * - text steps mix the text toward the background; accent and status colours are the theme's
 *   own, and every colour that carries meaning is nudged (lighter on dark, darker on light)
 *   until it reaches its contrast target on every plane:
 *   text ≥ 4.5:1, muted text ≥ 4.5:1, faint text ≥ 3:1, accent/status ≥ 3:1, status ink ≥ 4.5:1.
 *
 * Agent identity, mascot and `--paper` tokens are never touched. Kotilo Dark/Light have no seed:
 * their tokens are `index.css` itself, so applying them clears every override.
 */
import { contrast, ensureContrast, luminance, mix, rgba } from "./color";
import { ansiVar } from "./palette";
import { themeById, type Ansi16, type TerminalColors, type ThemeDef, type ThemeKind, type ThemeSeed } from "./catalogue";

/** Every CSS variable a derived theme sets (and a Kotilo theme clears). */
export const THEME_TOKEN_NAMES = [
  "--bg",
  "--surface-1",
  "--surface-2",
  "--surface-3",
  "--surface-4",
  "--surface-5",
  "--surface-selected",
  "--track",
  "--terminal-bg",
  "--border",
  "--border-strong",
  "--text",
  "--text-2",
  "--text-3",
  "--text-muted",
  "--text-faint",
  "--accent",
  "--accent-soft",
  "--on-accent",
  ...(["working", "blocked", "done", "idle", "error"] as const).flatMap((s) => [`--status-${s}`, `--status-${s}-ink`, `--status-${s}-bg`]),
  ...(
    ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white", "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite"] as Array<keyof Ansi16>
  ).map(ansiVar),
  "--terminal-selection",
  "--terminal-selection-inactive",
  "--elev-float",
  "--halo-working",
  "--halo-blocked",
  "--scrim",
  "--checkerboard-a",
  "--checkerboard-b",
] as const;

export type ThemeTokens = Record<(typeof THEME_TOKEN_NAMES)[number], string>;

const WHITE = "#ffffff";
const BLACK = "#000000";

/** Lowest contrast between neighbouring planes: visible without a border. */
export const PLANE_CONTRAST = 1.13;
/** Lowest contrast between a dark terminal and the panel around it. */
export const WELL_CONTRAST = 1.08;

/** The first amount from `start` on whose colour (`at`) passes `ok`. */
function firstStep(start: number, at: (amount: number) => string, ok: (color: string) => boolean): number {
  let amount = start;
  while (amount < 0.5 && !ok(at(amount))) amount += 0.005;
  return amount;
}

/** Nudges `color` until it reaches `min` against every background in `on`. */
function readable(color: string, on: string[], min: number, toward: string): string {
  let result = color;
  for (let pass = 0; pass < 4; pass++) {
    const worst = on.reduce((acc, bg) => (contrast(result, bg) < contrast(result, acc) ? bg : acc), on[0]!);
    if (contrast(result, worst) >= min) return result;
    result = ensureContrast(result, worst, min, toward);
  }
  return result;
}

/** Selection tint for the terminal when the port has none (Kotilo style: accent at 25 %/22 %). */
function derivedSelection(accent: string, kind: ThemeKind): { selection: string; selectionInactive: string } {
  return kind === "dark"
    ? { selection: rgba(accent, 0.25), selectionInactive: rgba(accent, 0.14) }
    : { selection: rgba(accent, 0.22), selectionInactive: rgba(accent, 0.12) };
}

export function deriveTokens(seed: ThemeSeed, kind: ThemeKind, terminal: TerminalColors): ThemeTokens {
  const dark = kind === "dark";
  const toward = dark ? WHITE : BLACK;
  const base = seed.bg;
  const fg = seed.fg;

  const apart = (from: string) => (color: string) => contrast(color, from) >= PLANE_CONTRAST;
  const bg = dark ? mix(base, BLACK, 0.25) : mix(base, fg, firstStep(0.07, (a) => mix(base, fg, a), apart(base)));
  const step = (amount: number) => (dark ? mix(bg, fg, amount) : mix(base, fg, amount));
  const panel = dark
    ? firstStep(0.07, step, (c) => apart(bg)(c) && luminance(c) > luminance(terminal.background) && contrast(c, terminal.background) >= WELL_CONTRAST)
    : 0;
  const raised = firstStep(dark ? panel + 0.05 : 0.06, step, apart(step(panel)));
  const surface = {
    s1: bg,
    s2: step(panel),
    s3: step(panel + (raised - panel) * 0.3),
    s4: step(raised),
    s5: step(raised + 0.025),
    selected: step(raised + 0.06),
    track: step(raised + 0.05),
  };
  // Text sits on every plane, and on the controls of the raised one.
  const grounds = [bg, surface.s2, surface.s4, surface.s5];

  const text = readable(fg, grounds, 4.5, toward);
  const accent = readable(seed.accent, grounds, 3, toward);
  const plain = dark ? bg : WHITE;
  const onAccent = contrast(accent, plain) >= contrast(accent, text) ? plain : text;

  const status = (hue: string) => {
    const color = readable(hue, grounds, 3, toward);
    const tint = dark ? 0.14 : 0.1;
    const ink = readable(mix(color, toward, dark ? 0.3 : 0.25), [...grounds, mix(surface.s2, color, tint)], 4.5, toward);
    return { color, ink, bg: rgba(color, tint) };
  };
  const working = status(seed.yellow);
  const blocked = status(seed.red);
  const done = status(seed.blue);
  const idle = status(seed.green);

  const tokens: Partial<ThemeTokens> = {
    "--bg": bg,
    "--surface-1": surface.s1,
    "--surface-2": surface.s2,
    "--surface-3": surface.s3,
    "--surface-4": surface.s4,
    "--surface-5": surface.s5,
    "--surface-selected": surface.selected,
    "--track": surface.track,
    "--terminal-bg": terminal.background,
    "--border": rgba(fg, 0.1),
    "--border-strong": rgba(fg, dark ? 0.13 : 0.17),
    "--text": text,
    "--text-2": readable(mix(text, bg, 0.12), grounds, 4.5, toward),
    "--text-3": readable(mix(text, bg, 0.25), grounds, 4.5, toward),
    "--text-muted": readable(mix(text, bg, 0.42), grounds, 4.5, toward),
    "--text-faint": readable(mix(text, bg, 0.5), grounds, 3, toward),
    "--accent": accent,
    "--accent-soft": rgba(accent, dark ? 0.14 : 0.12),
    "--on-accent": onAccent,
    "--terminal-selection": terminal.selection,
    "--terminal-selection-inactive": terminal.selectionInactive ?? terminal.selection,
    "--elev-float": `0 18px 50px ${dark ? rgba(BLACK, 0.55) : rgba(fg, 0.18)}`,
    "--halo-working": `0 0 0 4px ${rgba(working.color, dark ? 0.05 : 0.08)}`,
    "--halo-blocked": `0 0 0 4px ${rgba(blocked.color, dark ? 0.08 : 0.1)}, 0 0 40px ${rgba(blocked.color, dark ? 0.1 : 0.08)}`,
    "--scrim": dark ? rgba(BLACK, 0.5) : rgba(fg, 0.3),
    "--checkerboard-a": dark ? mix(bg, fg, 0.13) : mix(base, fg, 0.12),
    "--checkerboard-b": dark ? mix(bg, fg, 0.09) : mix(base, fg, 0.2),
  };
  for (const [name, s] of [
    ["working", working],
    ["blocked", blocked],
    ["done", done],
    ["idle", idle],
    ["error", blocked],
  ] as const) {
    tokens[`--status-${name}`] = s.color;
    tokens[`--status-${name}-ink`] = s.ink;
    tokens[`--status-${name}-bg`] = s.bg;
  }
  for (const [key, value] of Object.entries(terminal.ansi) as Array<[keyof Ansi16, string]>) {
    tokens[ansiVar(key) as keyof ThemeTokens] = value;
  }
  return tokens as ThemeTokens;
}

/** The terminal colours a theme brings (port values; cursor/selection from the accent if missing). */
export function terminalColorsOf(theme: ThemeDef): TerminalColors {
  const port = theme.terminal;
  const accent = theme.seed?.accent ?? port.cursor ?? port.foreground;
  const derived = derivedSelection(accent, theme.kind);
  return {
    background: port.background,
    foreground: port.foreground,
    cursor: port.cursor ?? accent,
    selection: port.selection ?? derived.selection,
    selectionInactive: port.selection ? port.selectionInactive : derived.selectionInactive,
    ansi: port.ansi,
  };
}

/** Tokens to set for a theme, or `null` for Kotilo (clear every override, `index.css` applies). */
export function themeTokens(theme: ThemeDef): ThemeTokens | null {
  if (!theme.seed) return null;
  return deriveTokens(theme.seed, theme.kind, terminalColorsOf(theme));
}

const cache = new Map<string, ThemeTokens | null>();

export function themeTokensById(id: string): ThemeTokens | null {
  if (!cache.has(id)) {
    const theme = themeById(id);
    cache.set(id, theme ? themeTokens(theme) : null);
  }
  return cache.get(id) ?? null;
}
