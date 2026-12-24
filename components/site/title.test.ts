import { describe, expect, it } from "vitest";

import { blockWidth, capsWidth, splitHeroTitle, titleLines } from "./title";

describe("grand titre de l'accueil", () => {
  it("un mot par ligne, un mot court reste avec le suivant", () => {
    expect(titleLines("Data Scientist")).toEqual(["Data", "Scientist"]);
    expect(titleLines("Ingénieur en intelligence artificielle & Data")).toEqual(["Ingénieur", "en intelligence", "artificielle", "& Data"]);
  });

  it("deux blocs de longueur voisine, sans perdre de mot", () => {
    expect(splitHeroTitle("Data Scientist")).toEqual({ left: ["Data"], right: ["Scientist"] });
    for (const title of ["Développeur Full Stack", "Ingénieur en intelligence artificielle & Data"]) {
      const { left, right } = splitHeroTitle(title);
      expect([...left, ...right].join(" ")).toBe(title);
      expect(left.length).toBeGreaterThan(0);
      expect(right.length).toBeGreaterThan(0);
    }
  });

  it("un seul mot reste entier ; un titre vide ne casse rien", () => {
    expect(splitHeroTitle("Portfolio")).toEqual({ left: ["Portfolio"], right: [] });
    expect(splitHeroTitle("  ")).toEqual({ left: [], right: [] });
    expect(blockWidth([])).toBeGreaterThan(0);
  });

  it("largeur : celle de la ligne la plus longue, accents ignorés", () => {
    expect(capsWidth("é")).toBe(capsWidth("E"));
    expect(blockWidth(["Data", "Scientist"])).toBe(capsWidth("Scientist"));
  });
});
