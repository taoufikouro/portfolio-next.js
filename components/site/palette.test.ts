import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// Palette publique : contrastes WCAG AA mesurés sur les valeurs de `site.css`.

const css = readFileSync(join(process.cwd(), "app", "(site)", "site.css"), "utf8");

function token(name: string): string {
  const match = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css);
  if (!match) throw new Error(`jeton absent : ${name}`);
  return match[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const PALETTE = {
  mist: "#eceef0",
  white: "#ffffff",
  chrome: "#c3c8ce",
  steel: "#555b63",
  ash: "#a7adb5",
  graphite: "#1b1e22",
  ink: "#0a0b0d",
};

describe("palette publique", () => {
  it("valeurs finales, et aucun autre jeton", () => {
    const names = [...css.matchAll(/--color-([a-z]+):\s*#/g)].map((match) => match[1]);
    expect(Object.fromEntries(names.map((name) => [name, token(name)]))).toEqual(PALETTE);
  });

  it("texte courant : au moins 4,5", () => {
    const pairs: [string, string][] = [
      ["ink", "mist"],
      ["steel", "mist"],
      ["ink", "white"],
      ["steel", "white"],
      // Section « Projets », menu mobile, boutons et blocs de code.
      ["white", "ink"],
      ["mist", "ink"],
      ["ash", "ink"],
      ["white", "graphite"],
      ["ash", "graphite"],
    ];
    for (const [text, background] of pairs) {
      expect(contrast(token(text), token(background)), `${text} sur ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("contour de focus : au moins 3 sur clair et sur noir", () => {
    expect(contrast(token("ink"), token("mist"))).toBeGreaterThanOrEqual(3);
    expect(contrast(token("white"), token("graphite"))).toBeGreaterThanOrEqual(3);
  });

  it("combinaisons interdites, mesurées : `ash` sur clair, `steel` sur noir, `chrome` en texte sur clair", () => {
    expect(contrast(token("ash"), token("mist"))).toBeLessThan(4.5);
    expect(contrast(token("steel"), token("ink"))).toBeLessThan(4.5);
    expect(contrast(token("chrome"), token("mist"))).toBeLessThan(4.5);
  });
});
