"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { claimVisit, parseVisitPath, VISIT_ENDPOINT } from "@/lib/visits/paths";

/** Envois déjà faits dans cette page (repli quand `sessionStorage` est indisponible). */
const sent = new Map<string, number>();

function sessionStorageOrNull(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** `sendBeacon` (texte brut, sans requête préalable), sinon `fetch` sans cookie ; toute erreur est ignorée. */
function send(path: string) {
  const body = JSON.stringify({ path });
  try {
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(VISIT_ENDPOINT, body)) return;
  } catch {
    // Repli sur fetch.
  }
  fetch(VISIT_ENDPOINT, {
    method: "POST",
    body,
    keepalive: true,
    credentials: "omit",
    headers: { "content-type": "text/plain;charset=UTF-8" },
  }).catch(() => {});
}

/**
 * Compteur de visites interne : signale chaque affichage d'une page publique
 * (chargement et navigation côté client), au plus une fois par page et par
 * onglet toutes les 30 minutes. N'est monté que dans le layout du site public,
 * jamais dans l'admin ; un chemin `/admin` n'est de toute façon jamais envoyé.
 * Aucun cookie, rien dans `localStorage` ; ne rend rien et ne bloque rien.
 */
export function VisitTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || !parseVisitPath(pathname)) return;
    if (!claimVisit(pathname, Date.now(), sessionStorageOrNull(), sent)) return;
    send(pathname);
  }, [pathname]);

  return null;
}
