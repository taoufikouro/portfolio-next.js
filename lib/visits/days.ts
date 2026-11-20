// Jours du compteur de visites (module pur).
//
// Un jour est une clé `AAAA-MM-JJ` dans le fuseau de l'admin (Europe/Paris) :
// une visite à 0 h 30 heure de Paris compte pour ce jour-là, même s'il est
// encore la veille en UTC. En base, la colonne `day` est une date sans heure
// (`DATE`) : Prisma la lit et l'écrit comme minuit UTC de ce jour.

import { ADMIN_TIME_ZONE } from "@/lib/validation/article";

const DAY_KEY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: ADMIN_TIME_ZONE,
});

const DAY_MS = 24 * 60 * 60 * 1000;

/** Jour `AAAA-MM-JJ` d'un instant, dans le fuseau de l'admin. */
export function dayKey(instant: Date): string {
  const parts = DAY_KEY_FORMAT.formatToParts(instant);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Valeur de la colonne `day` (minuit UTC) pour une clé `AAAA-MM-JJ`. */
export function dateOfDay(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

/** Clé `AAAA-MM-JJ` d'une valeur lue dans la colonne `day` (minuit UTC). */
export function keyOfStoredDay(day: Date): string {
  return day.toISOString().slice(0, 10);
}

/** Les `days` jours qui finissent par celui de `now` (fuseau de l'admin), du plus ancien au plus récent. */
export function lastDays(now: Date, days: number): string[] {
  const today = dateOfDay(dayKey(now)).getTime();
  return Array.from({ length: days }, (_, index) => keyOfStoredDay(new Date(today - (days - 1 - index) * DAY_MS)));
}
