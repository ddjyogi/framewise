import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Reads the real colour tokens from theme.css, so a palette change that breaks contrast fails here.
const css = readFileSync(join(process.cwd(), "src/app/theme.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`missing ${selector}`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const shared = block(":root");
const themes = {
  dark: { ...shared, ...block(':root, :root[data-theme="dark"]') },
  light: { ...shared, ...block(':root[data-theme="light"]') },
};

function rgb(value: string): [number, number, number] {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (!hex) throw new Error(`not a solid colour: ${value}`);
  return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]) {
  const f = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a: string, b: string) {
  const [x, y] = [luminance(rgb(a)), luminance(rgb(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const TEXT = ["--ink", "--ink-2", "--muted", "--link", "--score-ink", "--error", "--loved", "--divided", "--nope"];
const SURFACES = ["--bg", "--panel", "--surface-muted"];

describe.each(Object.entries(themes))("%s theme contrast", (_name, t) => {
  it.each(TEXT.flatMap((text) => SURFACES.map((surface) => [text, surface])))("%s on %s is at least 4.5:1", (text, surface) => {
    expect(contrast(t[text], t[surface])).toBeGreaterThanOrEqual(4.5);
  });
  it("button text on the accent is at least 4.5:1, also on hover", () => {
    expect(contrast(t["--accent-ink"], t["--accent"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["--accent-ink"], t["--accent-hover"])).toBeGreaterThanOrEqual(4.5);
  });
  it("field borders and focus rings are at least 3:1 against the page and panels", () => {
    for (const surface of ["--bg", "--panel"]) {
      expect(contrast(t["--field-line"], t[surface])).toBeGreaterThanOrEqual(3);
      expect(contrast(t["--focus"], t[surface])).toBeGreaterThanOrEqual(3);
    }
  });
  it("notices are readable", () => {
    if (t["--notice-bg"].startsWith("#")) expect(contrast(t["--notice-ink"], t["--notice-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["--notice-ink"], t["--bg"])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the dark header, the same in both themes", () => {
  it("keeps its text, field border and focus ring readable", () => {
    expect(contrast(shared["--top-ink"], shared["--top-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(shared["--top-muted"], shared["--top-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(shared["--top-muted"], shared["--top-hover"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(shared["--top-field-line"], shared["--top-bg"])).toBeGreaterThanOrEqual(3);
    expect(contrast(shared["--lime"], shared["--top-bg"])).toBeGreaterThanOrEqual(3);
    expect(contrast(shared["--lime-ink"], shared["--lime"])).toBeGreaterThanOrEqual(4.5);
  });
});
