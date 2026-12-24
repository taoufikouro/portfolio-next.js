// Calculs du parcours du réseau entre les emplacements (module pur, testé).

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
/** Départ vif, arrivée longue et douce. */
export const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 4;

export type SlotState = {
  /** Où se trouve le réseau : `0` sur le premier emplacement, `1.5` à mi-chemin entre le deuxième et le troisième. */
  place: number;
  /** Quelle formation : même échelle, mais les neurones peuvent se ranger plus tard. */
  form: number;
  /** Emplacements éloignés : le réseau est passé hors de l'écran, sans traverser les textes. */
  far: boolean;
};

/** Au-delà de cette distance (en hauteurs d'écran), le réseau sort de l'écran au lieu de le traverser. */
const FAR = 1.55;
const HOLD = 0.2;

/**
 * Position et formation pour un centre d'écran donné (`middle`, en pixels de
 * page), entre les centres des emplacements.
 * - Voisins : les neurones volent de l'un à l'autre, avec un palier autour de chacun.
 * - Éloignés : le réseau suit son emplacement jusqu'à sortir de l'écran,
 *   puis arrive avec le suivant, et s'y range en montant.
 */
export function slotState(centers: readonly number[], middle: number, viewport: number): SlotState {
  const last = Math.max(0, centers.length - 1);
  if (centers.length === 0 || middle <= centers[0]) return { place: 0, form: 0, far: false };
  for (let index = 0; index < last; index += 1) {
    const [from, to] = [centers[index], centers[index + 1]];
    if (middle >= to) continue;
    if (to - from > viewport * FAR) {
      const arrival = (to - middle) / viewport;
      return { place: index + (middle > (from + to) / 2 ? 1 : 0), form: index + smooth((0.62 - arrival) / 0.5), far: true };
    }
    const t = index + smooth(((middle - from) / (to - from) - HOLD) / (1 - 2 * HOLD));
    return { place: t, form: t, far: false };
  }
  return { place: last, form: last, far: false };
}
