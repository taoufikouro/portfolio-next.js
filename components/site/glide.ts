// Calculs du défilement (module pur, testé).

/** Rattrapage par seconde : crans d'une molette, ou pavé tactile (déjà lissé par le système). */
export const WHEEL_RATE = 9;
export const FINE_RATE = 22;

/** Position suivante : le même trajet quelle que soit la fréquence de l'écran. */
export function approach(position: number, target: number, rate: number, delta: number): number {
  const next = target + (position - target) * Math.exp(-rate * delta);
  return Math.abs(target - next) < 0.35 ? target : next;
}

/** Une molette envoie des crans entiers et larges ; un pavé tactile, de petits pas. */
export const isFine = (deltaY: number, deltaMode: number) => deltaMode === 0 && Math.abs(deltaY) < 50;

/** Distance en pixels d'un événement de molette (en pixels, en lignes ou en pages). */
export function wheelDistance(deltaY: number, deltaMode: number, viewport: number): number {
  return deltaMode === 1 ? deltaY * 40 : deltaMode === 2 ? deltaY * viewport * 0.9 : deltaY;
}

/** Durée du trajet vers une ancre, en millisecondes. */
export const glideLength = (distance: number) => Math.min(1500, 650 + Math.abs(distance) * 0.13);

/** Départ et arrivée doux. */
export const glideEase = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
