import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/visites/route";
import { fakeDb, fakeId, resetFakes } from "@/test/fakes";

import { dateOfDay, dayKey, keyOfStoredDay, lastDays } from "./days";
import { handleVisitRequest, incrementPageView, isCrossSite, isLikelyBot } from "./record";

vi.mock("@/lib/db", async () => ({ db: (await import("@/test/fakes")).fakeDb.client }));

beforeEach(() => resetFakes());

const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const NOW = new Date("2026-11-19T10:00:00.000Z");

function visitRequest(
  body: unknown,
  { headers = {}, raw = false }: { headers?: Record<string, string>; raw?: boolean } = {},
): Request {
  return new Request("http://localhost:3000/api/visites", {
    method: "POST",
    body: raw ? String(body) : JSON.stringify(body),
    headers: {
      "content-type": "text/plain;charset=UTF-8",
      "user-agent": BROWSER,
      "sec-fetch-site": "same-origin",
      origin: "http://localhost:3000",
      ...headers,
    },
  });
}

function views() {
  return fakeDb.pageViews.map((row) => ({ path: row.path, day: keyOfStoredDay(row.day), views: row.views }));
}

function addProject(slug: string, isPublished: boolean) {
  fakeDb.projects.push({ id: fakeId(), title: slug, position: fakeDb.projects.length, slug, isPublished });
}

function addArticle(slug: string | null, status: "DRAFT" | "PUBLISHED") {
  const date = new Date("2026-11-01T00:00:00.000Z");
  fakeDb.articles.push({
    id: fakeId(),
    slug,
    status,
    publishedVersionId: status === "PUBLISHED" ? fakeId() : null,
    draftVersionId: status === "DRAFT" ? fakeId() : null,
    publishedAt: status === "PUBLISHED" ? date : null,
    lastPublishedAt: null,
    createdAt: date,
    updatedAt: date,
  });
}

describe("jours du compteur (fuseau de l'admin)", () => {
  it("une visite à 0 h 30 heure de Paris compte pour ce jour, pas pour la veille en UTC", () => {
    expect(dayKey(new Date("2026-11-18T23:30:00.000Z"))).toBe("2026-11-19");
    expect(dayKey(new Date("2026-07-18T22:30:00.000Z"))).toBe("2026-07-19");
  });

  it("stocke le jour à minuit UTC et le relit sans décalage", () => {
    expect(dateOfDay("2026-11-19").toISOString()).toBe("2026-11-19T00:00:00.000Z");
    expect(keyOfStoredDay(dateOfDay("2026-11-19"))).toBe("2026-11-19");
  });

  it("liste les derniers jours, changement d'heure et de mois compris", () => {
    expect(lastDays(new Date("2026-11-02T10:00:00.000Z"), 3)).toEqual(["2026-10-31", "2026-11-01", "2026-11-02"]);
    expect(lastDays(new Date("2026-10-26T10:00:00.000Z"), 2)).toEqual(["2026-10-25", "2026-10-26"]);
  });
});

describe("incrementPageView", () => {
  it("crée le compteur du jour à la première vue, puis l'incrémente", async () => {
    await incrementPageView("/", NOW);
    expect(views()).toEqual([{ path: "/", day: "2026-11-19", views: 1 }]);
    await incrementPageView("/", NOW);
    await incrementPageView("/", NOW);
    expect(views()).toEqual([{ path: "/", day: "2026-11-19", views: 3 }]);
  });

  it("un compteur par chemin et par jour", async () => {
    await incrementPageView("/", NOW);
    await incrementPageView("/projets", NOW);
    await incrementPageView("/", new Date("2026-11-20T10:00:00.000Z"));
    expect(views()).toEqual([
      { path: "/", day: "2026-11-19", views: 1 },
      { path: "/projets", day: "2026-11-19", views: 1 },
      { path: "/", day: "2026-11-20", views: 1 },
    ]);
  });

  it("deux premières vues simultanées : l'unicité violée devient un incrément", async () => {
    await incrementPageView("/", NOW);
    vi.spyOn(fakeDb.client.pageView, "upsert").mockRejectedValueOnce(Object.assign(new Error("doublon"), { code: "P2002" }));
    await incrementPageView("/", NOW);
    expect(views()).toEqual([{ path: "/", day: "2026-11-19", views: 2 }]);
  });
});

describe("handleVisitRequest", () => {
  it("compte une page fixe (204)", async () => {
    expect(await handleVisitRequest(visitRequest({ path: "/formations" }), NOW)).toBe(204);
    expect(views()).toEqual([{ path: "/formations", day: "2026-11-19", views: 1 }]);
  });

  it.each(["/admin", "/admin/connexion", "/admin/articles"])("refuse un chemin /admin (%s) sans rien écrire", async (path) => {
    expect(await handleVisitRequest(visitRequest({ path }), NOW)).toBe(400);
    expect(fakeDb.pageViews).toHaveLength(0);
  });

  it.each([
    ["chemin inconnu", { path: "/contact" }],
    ["chemin trop long", { path: `/articles/${"a".repeat(120)}` }],
    ["chemin avec requête", { path: "/?utm=x" }],
    ["chemin absent", {}],
    ["champ en trop", { path: "/", visitor: "abc" }],
    ["chemin d'un autre type", { path: 1 }],
    ["tableau", ["/"]],
  ])("refuse un corps invalide : %s (400)", async (_, body) => {
    expect(await handleVisitRequest(visitRequest(body), NOW)).toBe(400);
    expect(fakeDb.pageViews).toHaveLength(0);
  });

  it("refuse un corps qui n'est pas du JSON ou qui est trop gros (400)", async () => {
    expect(await handleVisitRequest(visitRequest("path=/", { raw: true }), NOW)).toBe(400);
    expect(await handleVisitRequest(visitRequest({ path: "/", pad: "x".repeat(600) }), NOW)).toBe(400);
    expect(fakeDb.pageViews).toHaveLength(0);
  });

  it("compte un projet publié, refuse un projet absent ou non publié (404)", async () => {
    addProject("publie", true);
    addProject("cache", false);
    expect(await handleVisitRequest(visitRequest({ path: "/projets/publie" }), NOW)).toBe(204);
    expect(await handleVisitRequest(visitRequest({ path: "/projets/cache" }), NOW)).toBe(404);
    expect(await handleVisitRequest(visitRequest({ path: "/projets/absent" }), NOW)).toBe(404);
    expect(views()).toEqual([{ path: "/projets/publie", day: "2026-11-19", views: 1 }]);
  });

  it("compte un article publié, refuse un brouillon (404)", async () => {
    addArticle("en-ligne", "PUBLISHED");
    addArticle(null, "DRAFT");
    expect(await handleVisitRequest(visitRequest({ path: "/articles/en-ligne" }), NOW)).toBe(204);
    expect(await handleVisitRequest(visitRequest({ path: "/articles/brouillon" }), NOW)).toBe(404);
    expect(views()).toEqual([{ path: "/articles/en-ligne", day: "2026-11-19", views: 1 }]);
  });

  it("ignore les robots connus et un agent utilisateur absent (204, rien d'écrit)", async () => {
    const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
    expect(await handleVisitRequest(visitRequest({ path: "/" }, { headers: { "user-agent": googlebot } }), NOW)).toBe(204);
    expect(await handleVisitRequest(visitRequest({ path: "/" }, { headers: { "user-agent": "" } }), NOW)).toBe(204);
    expect(fakeDb.pageViews).toHaveLength(0);
  });

  it("refuse une requête venue d'un autre site (403)", async () => {
    const other = { "sec-fetch-site": "cross-site", origin: "https://exemple.test" };
    expect(await handleVisitRequest(visitRequest({ path: "/" }, { headers: other }), NOW)).toBe(403);
    expect(
      await handleVisitRequest(visitRequest({ path: "/" }, { headers: { "sec-fetch-site": "", origin: "https://exemple.test" } }), NOW),
    ).toBe(403);
    expect(fakeDb.pageViews).toHaveLength(0);
  });

  it("une erreur de la base répond 500 sans lever d'exception", async () => {
    vi.spyOn(fakeDb.client.pageView, "upsert").mockRejectedValueOnce(new Error("base indisponible"));
    expect(await handleVisitRequest(visitRequest({ path: "/" }), NOW)).toBe(500);
  });
});

describe("isLikelyBot et isCrossSite", () => {
  it.each([
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "facebookexternalhit/1.1",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/142.0.0.0 Safari/537.36",
    "curl/8.9.1",
    "python-requests/2.32.3",
    "Mozilla/5.0 (Linux; Android 11; moto g power) Chrome-Lighthouse",
  ])("reconnaît un robot : %s", (userAgent) => {
    expect(isLikelyBot(userAgent)).toBe(true);
  });

  it("laisse passer un navigateur", () => {
    expect(isLikelyBot(BROWSER)).toBe(false);
    expect(isLikelyBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1")).toBe(false);
  });

  it("même origine acceptée, en-têtes absents acceptés", () => {
    expect(isCrossSite(visitRequest({ path: "/" }))).toBe(false);
    expect(isCrossSite(new Request("http://localhost:3000/api/visites", { method: "POST", body: "{}" }))).toBe(false);
  });
});

describe("POST /api/visites", () => {
  it("répond vide : 204 quand la visite est comptée", async () => {
    const response = await POST(visitRequest({ path: "/" }));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fakeDb.pageViews).toHaveLength(1);
  });

  it("répond vide : 400 pour un chemin /admin", async () => {
    const response = await POST(visitRequest({ path: "/admin" }));
    expect(response.status).toBe(400);
    expect(await response.text()).toBe("");
    expect(fakeDb.pageViews).toHaveLength(0);
  });
});
