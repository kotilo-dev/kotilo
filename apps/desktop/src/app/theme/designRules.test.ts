/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { contrast } from "./color";
import { PLANE_CONTRAST } from "./derive";

// Vitest runs from apps/desktop. Guards for DESIGN_SYSTEM §2–§3 in component sources.
const SRC = resolve(process.cwd(), "src");

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(tsx?|css)$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== "index.css") out.push(path);
  }
  return out;
}

function offenders(pattern: RegExp): string[] {
  return sources(SRC)
    .filter((path) => pattern.test(readFileSync(path, "utf8")))
    .map((path) => relative(SRC, path));
}

describe("design rules", () => {
  it("no arbitrary font size below 11px", () => {
    expect(offenders(/text-\[(?:[0-9]|10)(?:\.\d+)?px\]/)).toEqual([]);
  });

  it("no legacy AgentDeck --color-* variables outside index.css", () => {
    expect(offenders(/var\(--color-/)).toEqual([]);
  });

  it("modal backdrops use the --scrim token", () => {
    expect(offenders(/rgba\(0,\s*0,\s*0,\s*0\.(?:35|5)\)/)).toEqual([]);
  });
});

describe("Kotilo tokens in index.css (D-100)", () => {
  const css = readFileSync(join(SRC, "index.css"), "utf8");
  const vars = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return new Map([...css.slice(start, css.indexOf("\n}", start)).matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));
  };

  it.each([":root", ':root[data-theme="light"]'])("%s: planes stand apart and text is readable on each", (selector) => {
    const v = vars(selector);
    const of = (name: string) => v.get(`--${name}`)!;
    expect(of("surface-1")).toBe(of("bg"));
    expect(contrast(of("bg"), of("surface-2"))).toBeGreaterThanOrEqual(PLANE_CONTRAST);
    expect(contrast(of("surface-2"), of("surface-4"))).toBeGreaterThanOrEqual(PLANE_CONTRAST);
    for (const ground of ["bg", "surface-2", "surface-4", "surface-5"]) {
      for (const name of ["text", "text-2", "text-3", "text-muted", "status-working-ink", "status-blocked-ink", "status-done-ink", "status-idle-ink"]) {
        expect(contrast(of(name), of(ground)), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const name of ["text-faint", "accent", "status-working", "status-blocked", "status-done", "status-idle"]) {
        expect(contrast(of(name), of(ground)), `${name} on ${ground}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
