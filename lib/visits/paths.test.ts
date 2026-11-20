import { describe, expect, it } from "vitest";

import { claimVisit, parseVisitPath, STATIC_VISIT_PATHS, VISIT_THROTTLE_MS, visitStorageKey, type VisitStorage } from "./paths";

describe("parseVisitPath", () => {
  it.each(STATIC_VISIT_PATHS)("accepte la page fixe %s", (path) => {
    expect(parseVisitPath(path)).toEqual({ kind: "static", path });
  });

  it("accepte une page de projet ou d'article, avec son slug", () => {
    expect(parseVisitPath("/projets/mon-projet")).toEqual({ kind: "project", path: "/projets/mon-projet", slug: "mon-projet" });
    expect(parseVisitPath("/articles/a1")).toEqual({ kind: "article", path: "/articles/a1", slug: "a1" });
  });

  it.each(["/admin", "/admin/", "/admin/connexion", "/admin/articles/123", "/administration", "/admin?x=1"])(
    "refuse tout chemin qui commence par /admin : %s",
    (path) => {
      expect(parseVisitPath(path)).toBeNull();
    },
  );

  it.each([
    ["vide", ""],
    ["sans barre initiale", "projets"],
    ["page inconnue", "/contact"],
    ["barre finale", "/projets/"],
    ["double barre", "//projets"],
    ["requête", "/projets?page=2"],
    ["ancre", "/articles#haut"],
    ["majuscules", "/Projets"],
    ["slug en majuscules", "/projets/Mon-Projet"],
    ["caractère encodé", "/projets/caf%C3%A9"],
    ["tiret double", "/projets/a--b"],
    ["sous-chemin", "/projets/a/b"],
    ["remontée", "/projets/../admin"],
    ["slug trop long", `/articles/${"a".repeat(81)}`],
    ["chemin trop long", `/${"a".repeat(120)}`],
    ["route d'API", "/api/visites"],
  ])("refuse un chemin invalide (%s)", (_, path) => {
    expect(parseVisitPath(path)).toBeNull();
  });

  it.each([undefined, null, 42, ["/"], { path: "/" }])("refuse une valeur qui n'est pas une chaîne (%j)", (value) => {
    expect(parseVisitPath(value)).toBeNull();
  });

  it("accepte un slug de 80 caractères", () => {
    const slug = "a".repeat(80);
    expect(parseVisitPath(`/articles/${slug}`)).toEqual({ kind: "article", path: `/articles/${slug}`, slug });
  });
});

function memoryStorage(): VisitStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

const failingStorage: VisitStorage = {
  getItem: () => {
    throw new Error("stockage refusé");
  },
  setItem: () => {
    throw new Error("stockage refusé");
  },
};

describe("claimVisit (un envoi par page et par onglet toutes les 30 minutes)", () => {
  const start = Date.UTC(2026, 10, 19, 10, 0);

  it("autorise la première visite et note l'heure dans sessionStorage", () => {
    const storage = memoryStorage();
    expect(claimVisit("/", start, storage, new Map())).toBe(true);
    expect(storage.items.get(visitStorageKey("/"))).toBe(String(start));
    // Seul le chemin sert de clé, l'heure de valeur : aucune donnée personnelle.
    expect([...storage.items.keys()]).toEqual(["visite:/"]);
  });

  it("refuse une nouvelle visite de la même page avant 30 minutes, l'accepte ensuite", () => {
    const storage = memoryStorage();
    const memory = new Map<string, number>();
    expect(claimVisit("/projets", start, storage, memory)).toBe(true);
    expect(claimVisit("/projets", start + 1, storage, memory)).toBe(false);
    expect(claimVisit("/projets", start + VISIT_THROTTLE_MS - 1, storage, memory)).toBe(false);
    expect(claimVisit("/projets", start + VISIT_THROTTLE_MS, storage, memory)).toBe(true);
  });

  it("compte chaque page séparément", () => {
    const storage = memoryStorage();
    const memory = new Map<string, number>();
    expect(claimVisit("/", start, storage, memory)).toBe(true);
    expect(claimVisit("/articles", start, storage, memory)).toBe(true);
  });

  it("se souvient d'un envoi d'un précédent chargement de l'onglet (sessionStorage)", () => {
    const storage = memoryStorage();
    claimVisit("/", start, storage, new Map());
    expect(claimVisit("/", start + 60_000, storage, new Map())).toBe(false);
  });

  it("sans stockage utilisable, la mémoire de la page limite les envois", () => {
    const memory = new Map<string, number>();
    expect(claimVisit("/", start, failingStorage, memory)).toBe(true);
    expect(claimVisit("/", start + 1, failingStorage, memory)).toBe(false);
    expect(claimVisit("/", start + 1, null, memory)).toBe(false);
  });

  it("une valeur stockée illisible ou future ne bloque pas la visite", () => {
    const storage = memoryStorage();
    storage.items.set(visitStorageKey("/"), "pas-un-nombre");
    expect(claimVisit("/", start, storage, new Map())).toBe(true);
    storage.items.set(visitStorageKey("/profil"), String(start + 10 * VISIT_THROTTLE_MS));
    expect(claimVisit("/profil", start, storage, new Map())).toBe(true);
  });
});
