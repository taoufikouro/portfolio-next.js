// Propagation du signal dans le réseau. Calculée par la carte graphique
// (`shaders.ts`), sans mémoire : l'état de chaque neurone se déduit de
// l'heure, donc il ne dérive jamais et une pause ne casse rien.

/** Durée entre deux passages, en secondes. */
export const PASS_SECONDS = 3.6;
/** Le front traverse tout le réseau en 1 / SPEED passage. */
export const SPEED = 1.2;
/** Part des neurones qui répondent à un passage. */
export const RESPONSE = 0.62;

/** Rang des lettres du titre dans la propagation : elles prolongent le cerveau, dont la sortie vaut 1. */
export const LETTER_DEPTH = 1.02;
export const LETTER_SPAN = 0.6;

/** Heure du signal après un clic : le passage en cours s'efface, un nouveau part de l'entrée. */
export function relaunch(clock: number, shift: number): number {
  return clock - Math.floor((clock - shift) / PASS_SECONDS + 1) * PASS_SECONDS;
}
