/**
 * DESIGN_SYSTEM §2.4 light-theme rule for avatar colours, as code: the tile is the ink at 30%
 * on white; the ink keeps its hue and saturation and is darkened until it reaches 4.8:1 on that
 * tile. The built-in agents' light tokens in `index.css` follow the same rule (the test checks
 * it); user adapters only carry their dark pair, so their light pair is derived here.
 */
import type { ResolvedTheme } from "./theme/resolvedTheme";

type Rgb = [number, number, number];

const LIGHT_TILE_INK_SHARE = 0.3;
const LIGHT_MIN_CONTRAST = 4.8;
const LIGHTNESS_STEP = 0.001;

function parseHex(hex: string): Rgb | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : null;
}

function toHex(c: Rgb): string {
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function luminance(c: Rgb): number {
  const lin = (v: number) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    const x = (t + 1) % 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [Math.round(channel(h + 1 / 3) * 255), Math.round(channel(h) * 255), Math.round(channel(h - 1 / 3) * 255)];
}

/** The light-theme tile and ink for an avatar whose dark-theme ink is `ink` (`#rrggbb`). */
export function lightAvatarColors(ink: string): { bg: string; ink: string } | null {
  const c = parseHex(ink);
  if (!c) return null;
  const tile = c.map((v) => Math.round(255 - LIGHT_TILE_INK_SHARE * (255 - v))) as Rgb;
  const [h, s, l] = rgbToHsl(c);
  let out = hslToRgb(h, s, l);
  for (let lightness = l; lightness > 0 && contrastRatio(out, tile) < LIGHT_MIN_CONTRAST; lightness -= LIGHTNESS_STEP) {
    out = hslToRgb(h, s, lightness);
  }
  return { bg: toHex(tile), ink: toHex(out) };
}

/** The colours to draw a user avatar with: its own pair on dark themes, the derived pair on light ones. */
export function avatarColorsForTheme(bg: string, ink: string, theme: ResolvedTheme): { bg: string; ink: string } {
  return (theme === "light" && lightAvatarColors(ink)) || { bg, ink };
}
