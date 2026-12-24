import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// Règles de mouvement du site public, vérifiées sur `site.css` et les composants.

const root = process.cwd();
const css = readFileSync(join(root, "app", "(site)", "site.css"), "utf8");

/** Contenu du bloc `@media (prefers-reduced-motion: no-preference) { … }`. */
function motionBlock(): { inside: string; outside: string } {
  const start = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  expect(start).toBeGreaterThan(-1);
  let depth = 0;
  let end = -1;
  for (let index = css.indexOf("{", start); index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    if (css[index] === "}") depth -= 1;
    if (depth === 0) {
      end = index;
      break;
    }
  }
  return { inside: css.slice(start, end + 1), outside: css.slice(0, start) + css.slice(end + 1) };
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

describe("mouvement du site public", () => {
  const { inside, outside } = motionBlock();

  it("toutes les animations et transitions sont sous prefers-reduced-motion: no-preference", () => {
    expect(outside).not.toMatch(/@keyframes|animation\s*:|transition\s*:/);
  });

  it("les keyframes n'animent que transform, opacity, clip-path et --spin", () => {
    const bodies = [...inside.matchAll(/@keyframes [\w-]+\s*\{([\s\S]*?\}\s*)\}/g)].map((match) => match[1]);
    expect(bodies.length).toBeGreaterThanOrEqual(10);
    for (const body of bodies) {
      const properties = [...body.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1]);
      for (const property of properties) expect(["transform", "opacity", "clip-path", "--spin"]).toContain(property);
    }
  });

  it("durées : 1200 ms au plus pour une entrée, 900 ms pour un geste", () => {
    for (const match of inside.matchAll(/animation:\s*([\w-]+)\s+(\d+)ms/g)) expect(Number(match[2]), match[1]).toBeLessThanOrEqual(1200);
    for (const match of inside.matchAll(/transition:([^;]+);/g)) {
      for (const [, value] of match[1].matchAll(/(\d+)ms/g)) expect(Number(value), match[1]).toBeLessThanOrEqual(900);
    }
    expect(inside).not.toMatch(/animation:\s*[\w-]+\s+[\d.]+s\b/);
  });

  it("aucune boucle infinie en CSS", () => {
    expect(css).not.toMatch(/\binfinite\b/);
  });

  it("entrées (animations à durée) en fill-mode backwards : l'état final est l'état normal de la page", () => {
    const timed = [...inside.matchAll(/animation:\s*([\w-]+)\s+\d+ms[^;]*;/g)];
    expect(timed.length).toBeGreaterThanOrEqual(8);
    for (const match of timed) expect(match[0], match[1]).toContain("backwards");
  });

  it("mouvements liés au défilement : seulement sous @supports (animation-timeline), sans durée", () => {
    const start = inside.indexOf("@supports (animation-timeline: view())");
    expect(start).toBeGreaterThan(-1);
    expect(inside.slice(0, start)).not.toMatch(/animation-timeline/);
    const linked = [...inside.slice(start).matchAll(/animation:\s*([\w-]+)([^;]*);\s*animation-timeline:/g)];
    expect(linked.map((match) => match[1]).sort()).toEqual(["site-bar-in", "site-orbit-turn", "site-panel-back", "site-panel-shade"]);
    for (const match of linked) expect(match[2].trim(), match[1]).toBe("linear both");
  });

  it("apparition au défilement : rien n'est masqué hors de l'état « pending » posé par le script", () => {
    expect(outside).not.toMatch(/data-reveal/);
    expect(css).toMatch(/\[data-reveal="pending"\]\[data-kind="cut"\] \{\s*opacity: 0;/);
    expect(css).not.toMatch(/\[data-reveal(=""|)\][^{]*\{\s*opacity: 0/);
    const script = readFileSync(join(root, "components", "site", "SiteMotion.tsx"), "utf8");
    expect(script).toContain('matchMedia("(prefers-reduced-motion: reduce)")');
  });

  it("réseau : image fixe sous prefers-reduced-motion", () => {
    const stage = readFileSync(join(root, "components", "site", "network", "NetworkStage.tsx"), "utf8");
    expect(stage).toContain("prefers-reduced-motion: reduce");
  });

  it("défilement lissé : désactivé sous prefers-reduced-motion", () => {
    const script = readFileSync(join(root, "components", "site", "SmoothScroll.tsx"), "utf8");
    expect(script).toContain('matchMedia("(prefers-reduced-motion: reduce)")');
    expect(script.match(/if \(query\.matches \|\|/g)).toHaveLength(2);
  });

  it("aucune classe animate-* ni bibliothèque d'animation dans le site", () => {
    const files = [...sourceFiles(join(root, "components", "site")), ...sourceFiles(join(root, "app", "(site)"))];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/\banimate-|framer-motion|from "(three|gsap|motion|lenis)/);
    }
  });
});
