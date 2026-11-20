// Compteur de visites interne : règles des chemins comptés et limite côté navigateur.
//
// Module pur, sans dépendance : utilisé par le navigateur (`VisitTracker`) et
// par la route d'enregistrement (`lib/visits/record.ts`). Aucune donnée
// personnelle : seul le chemin de la page est transmis, jamais l'adresse IP,
// un identifiant de visiteur ou un cookie.

/** Route publique d'enregistrement (POST, écriture seule). */
export const VISIT_ENDPOINT = "/api/visites";

/** Longueur maximale d'un chemin compté (`/articles/` + slug de 80 caractères, avec marge). */
export const VISIT_PATH_MAX_LENGTH = 100;

/** Taille maximale du corps de la requête, en octets. */
export const VISIT_BODY_MAX_BYTES = 512;

/** Un seul envoi par page et par onglet pendant cette durée (30 minutes). */
export const VISIT_THROTTLE_MS = 30 * 60 * 1000;

/** Pages fixes du site public (voir `app/(site)/`). */
export const STATIC_VISIT_PATHS = ["/", "/projets", "/articles", "/formations", "/competences", "/profil"] as const;

/** Slug d'une page de détail : minuscules, chiffres et tirets simples (comme `lib/slug.ts`), 80 caractères au plus. */
const DETAIL_PATH = /^\/(projets|articles)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const SLUG_MAX_LENGTH = 80;

export type VisitPath =
  | { kind: "static"; path: string }
  | { kind: "project" | "article"; path: string; slug: string };

/**
 * Chemin compté, ou `null` s'il est refusé : tout ce qui commence par
 * `/admin`, tout ce qui n'est ni une page fixe ni une page de détail d'un
 * projet ou d'un article (`/projets/<slug>`, `/articles/<slug>`), tout chemin
 * trop long, avec requête, ancre, barre finale ou caractère encodé.
 * L'existence du projet ou de l'article est vérifiée à part, côté serveur.
 */
export function parseVisitPath(value: unknown): VisitPath | null {
  if (typeof value !== "string") return null;
  if (value.length === 0 || value.length > VISIT_PATH_MAX_LENGTH) return null;
  if (value.startsWith("/admin")) return null;
  if ((STATIC_VISIT_PATHS as readonly string[]).includes(value)) return { kind: "static", path: value };
  const match = DETAIL_PATH.exec(value);
  if (!match || match[2].length > SLUG_MAX_LENGTH) return null;
  return { kind: match[1] === "projets" ? "project" : "article", path: value, slug: match[2] };
}

/** Clé `sessionStorage` d'une page (valeur : heure du dernier envoi, en millisecondes). */
export function visitStorageKey(path: string): string {
  return `visite:${path}`;
}

/** Sous-ensemble de `Storage` utilisé (remplaçable en test). */
export type VisitStorage = Pick<Storage, "getItem" | "setItem">;

/**
 * Réserve l'envoi d'une visite : `true` si aucune visite de cette page n'a été
 * envoyée depuis `VISIT_THROTTLE_MS` dans cet onglet, et note l'heure.
 * `sessionStorage` (vidé à la fermeture de l'onglet, aucune donnée
 * personnelle) ; s'il est indisponible ou lève une erreur, repli sur la
 * mémoire de la page (`memory`), qui couvre au moins le double rendu du mode
 * strict de React et les allers-retours sans rechargement.
 */
export function claimVisit(path: string, now: number, storage: VisitStorage | null, memory: Map<string, number>): boolean {
  const key = visitStorageKey(path);
  let last = memory.get(key) ?? null;
  try {
    const stored = storage?.getItem(key);
    const parsed = stored ? Number(stored) : Number.NaN;
    if (Number.isFinite(parsed)) last = Math.max(last ?? 0, parsed);
  } catch {
    // Stockage refusé (navigation privée, réglages) : la mémoire suffit.
  }
  // Une heure future (horloge modifiée) ne bloque pas indéfiniment.
  if (last !== null && last <= now && now - last < VISIT_THROTTLE_MS) return false;
  memory.set(key, now);
  try {
    storage?.setItem(key, String(now));
  } catch {
    // Idem : sans stockage, la limite ne vaut que pour la page ouverte.
  }
  return true;
}
