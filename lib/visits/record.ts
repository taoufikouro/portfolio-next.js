import "server-only";

import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/prisma-errors";

import { dateOfDay, dayKey } from "./days";
import { parseVisitPath, VISIT_BODY_MAX_BYTES, type VisitPath } from "./paths";

// Enregistrement d'une visite (route publique `POST /api/visites`).
//
// Seul le compteur du jour de la page est incrémenté : aucune adresse IP,
// aucun identifiant de visiteur, aucun cookie n'est lu ni enregistré.
// L'agent utilisateur et l'origine ne servent qu'à décider, sur le moment,
// si la requête est comptée ; ils ne sont jamais stockés.
//
// Le serveur ne peut pas reconnaître un visiteur (c'est voulu) : la limite
// d'un envoi par page toutes les 30 minutes est tenue par le navigateur
// (`claimVisit`). Le serveur, lui, refuse tout ce qui n'est pas une page
// publique existante, les requêtes venues d'un autre site et les robots
// connus ; un envoi forgé à la main reste possible et compterait.

/**
 * Robots connus, d'après leur agent utilisateur (moteurs de recherche,
 * aperçus de liens, outils d'audit, navigateurs sans interface, clients HTTP
 * en ligne de commande). Repérage simple et incomplet : un robot qui se fait
 * passer pour un navigateur est compté.
 */
const BOT_USER_AGENT =
  /bot\b|bot\/|crawl|spider|slurp|mediapartners|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|python|curl|wget|httpclient|java\/|go-http|node-fetch|undici|axios|okhttp|phantomjs|puppeteer|playwright|selenium/i;

/** Agent utilisateur absent ou reconnu comme robot. */
export function isLikelyBot(userAgent: string | null): boolean {
  return !userAgent || BOT_USER_AGENT.test(userAgent);
}

/**
 * Requête venue d'un autre site : `Sec-Fetch-Site` autre que `same-origin`,
 * ou en-tête `Origin` d'un autre hôte. Sans ces en-têtes (anciens navigateurs,
 * outils), la requête n'est pas refusée pour ce motif.
 */
export function isCrossSite(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

/** Corps `{"path": "/…"}` (texte brut, comme l'envoie `navigator.sendBeacon`), ou `null` s'il est invalide. */
async function readPath(request: Request): Promise<VisitPath | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > VISIT_BODY_MAX_BYTES) return null;
  let text: string;
  try {
    text = await request.text();
  } catch {
    return null;
  }
  if (new TextEncoder().encode(text).length > VISIT_BODY_MAX_BYTES) return null;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== "path") return null;
  return parseVisitPath((body as { path: unknown }).path);
}

/** La page de détail existe et est publique (projet publié, article publié). */
async function pageExists(visit: VisitPath): Promise<boolean> {
  if (visit.kind === "static") return true;
  if (visit.kind === "project") return (await db.project.count({ where: { slug: visit.slug, isPublished: true } })) > 0;
  return (
    (await db.article.count({ where: { slug: visit.slug, status: "PUBLISHED", publishedVersionId: { not: null } } })) > 0
  );
}

/** Ajoute une vue au compteur du jour de `path` (ligne créée au premier passage). */
export async function incrementPageView(path: string, now: Date = new Date()): Promise<void> {
  const where = { path_day: { path, day: dateOfDay(dayKey(now)) } };
  try {
    await db.pageView.upsert({
      where,
      create: { path, day: where.path_day.day, views: 1 },
      update: { views: { increment: 1 } },
      select: { views: true },
    });
  } catch (error) {
    // Deux premières visites simultanées : l'autre a créé la ligne, on l'incrémente.
    if (!isUniqueViolation(error)) throw error;
    await db.pageView.update({ where, data: { views: { increment: 1 } }, select: { views: true } });
  }
}

/**
 * Traite une requête d'enregistrement et renvoie son code HTTP (réponse
 * toujours vide) : 204 comptée ou ignorée (robot), 400 corps ou chemin
 * invalide (dont tout chemin `/admin`), 403 autre site, 404 projet ou article
 * absent ou non publié, 500 erreur de la base.
 */
export async function handleVisitRequest(request: Request, now: Date = new Date()): Promise<number> {
  if (isCrossSite(request)) return 403;
  const visit = await readPath(request);
  if (!visit) return 400;
  if (isLikelyBot(request.headers.get("user-agent"))) return 204;
  try {
    if (!(await pageExists(visit))) return 404;
    await incrementPageView(visit.path, now);
    return 204;
  } catch {
    // Rien n'est journalisé : la page visitée n'est pas bloquée, la visite est perdue.
    return 500;
  }
}
