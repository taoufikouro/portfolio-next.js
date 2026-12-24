import { describe, expect, it } from "vitest";

import { artOf } from "./NetworkArt";

describe("dessin d'un contenu sans image", () => {
  it("même slug, même dessin ; autre slug, autre dessin", () => {
    expect(artOf("projet-a")).toEqual(artOf("projet-a"));
    expect(artOf("projet-a")).not.toEqual(artOf("projet-b"));
  });

  it("le signal traverse toujours le réseau, sans valeur invalide", () => {
    for (const slug of ["", "é", "projet-a", "projet-b", "un-article"]) {
      const { links, neurons } = artOf(slug);
      expect(links.some((link) => link.lit)).toBe(true);
      expect(neurons.every(({ x, y, r }) => [x, y, r].every(Number.isFinite) && r > 0)).toBe(true);
    }
  });
});
