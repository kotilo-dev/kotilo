import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { avatarColorsForTheme, contrastRatio, lightAvatarColors } from "./avatarColors";

const css = readFileSync(join(__dirname, "..", "index.css"), "utf8");
const darkBlock = css.slice(css.indexOf(":root {"), css.indexOf(':root[data-theme="light"]'));
const lightStart = css.indexOf(':root[data-theme="light"]');
const lightBlock = css.slice(lightStart, css.indexOf("}", lightStart));

const token = (block: string, name: string) => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6});`).exec(block)?.[1]?.toLowerCase();
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

describe("light avatar colours (DESIGN_SYSTEM §2.4)", () => {
  const keys = ["claude", "codex", "copilot", "gemini", "opencode", "cursor", "qwen", "droid", "other"];

  it("reproduce the built-in light tokens from their dark ink (±2 per channel: those were rounded and stepped elsewhere)", () => {
    for (const key of keys) {
      const darkInk = token(darkBlock, `agent-${key}-ink`)!;
      const derived = lightAvatarColors(darkInk)!;
      for (const part of ["bg", "ink"] as const) {
        const want = rgb(token(lightBlock, `agent-${key}-${part}`)!);
        rgb(derived[part]).forEach((v, i) => expect(Math.abs(v - want[i]!), `${key} ${part}`).toBeLessThanOrEqual(2));
      }
      expect(contrastRatio(rgb(derived.ink), rgb(derived.bg)), key).toBeGreaterThanOrEqual(4.8);
    }
  });

  it("keeps a user avatar's own pair on dark themes and derives the light pair", () => {
    expect(avatarColorsForTheme("#1c262e", "#86c8f0", "dark")).toEqual({ bg: "#1c262e", ink: "#86c8f0" });
    const light = avatarColorsForTheme("#1c262e", "#86c8f0", "light");
    expect(light.bg).toBe("#dbeffb");
    expect(contrastRatio(rgb(light.ink), rgb(light.bg))).toBeGreaterThanOrEqual(4.8);
  });

  it("leaves a malformed colour as it is", () => {
    expect(lightAvatarColors("blue")).toBeNull();
    expect(avatarColorsForTheme("#000000", "blue", "light")).toEqual({ bg: "#000000", ink: "blue" });
  });
});
