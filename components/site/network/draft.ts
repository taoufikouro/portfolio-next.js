import { mix } from "./timeline";

// Construction d'une formation : neurones et liaisons rangés dans des tableaux
// prêts pour la carte graphique. Module pur.

export type Vec3 = [number, number, number];

/** Neurones d'une formation : 128 × 128, la taille d'une couche de texture. Le portrait les emploie tous. */
export const TABLE_WIDTH = 128;
export const TABLE_HEIGHT = 128;
export const NODE_COUNT = TABLE_WIDTH * TABLE_HEIGHT;
/** Liaisons d'une formation, au plus. */
export const MAX_EDGES = 20000;
const DUST = 170;

export type Network = {
  /** Par neurone : x, y, z, rayon. */
  places: Float32Array;
  /** Par neurone : rang dans la propagation (0 : entrée, 1 : sortie), encre (0 : chrome, 1 : noir), présence, surface (1 : la face arrière s'efface). */
  traits: Float32Array;
  /** Par liaison : source, cible. Le signal va toujours vers une profondeur au moins égale. */
  edges: Uint16Array;
  /** Par liaison : courbure (x, y, z), présence. */
  bends: Float32Array;
  /** Les premières liaisons sont droites (deux points suffisent), les autres sont courbes. */
  straight: number;
};

export type Draft = ReturnType<typeof createDraft>;

export function createDraft(random: () => number) {
  const places = new Float32Array(NODE_COUNT * 4);
  const traits = new Float32Array(NODE_COUNT * 4);
  const straight: number[][] = [];
  const curved: number[][] = [];
  const seen = new Set<number>();
  let count = 0;

  const at = (index: number): Vec3 => [places[index * 4], places[index * 4 + 1], places[index * 4 + 2]];
  const depthOf = (index: number) => traits[index * 4];

  /** Ajoute un neurone et rend son numéro. */
  function add([x, y, z]: Vec3, radius: number, depth: number, ink: number, presence = 1, surface = 0): number {
    if (count >= NODE_COUNT) throw new Error("Trop de neurones dans la formation");
    places.set([x, y, z, radius], count * 4);
    traits.set([Math.min(1, Math.max(0, depth)), ink, presence, surface], count * 4);
    count += 1;
    return count - 1;
  }

  /** Relie deux neurones, dans le sens du signal ; sans effet si la liaison existe déjà. */
  function link(a: number, b: number, presence = 0.5, bend: Vec3 = [0, 0, 0]) {
    if (a === b || straight.length + curved.length >= MAX_EDGES) return;
    const [from, to] = depthOf(a) <= depthOf(b) ? [a, b] : [b, a];
    const key = from * NODE_COUNT + to;
    if (seen.has(key)) return;
    seen.add(key);
    (bend.some((value) => value !== 0) ? curved : straight).push([from, to, ...bend, presence]);
  }

  /** Poussière en suspension : complète la formation et donne de la profondeur. */
  function finish(spread = 1): Network {
    // Au plus DUST grains ; les neurones en trop restent invisibles, au même endroit.
    for (let grain = 0; count < NODE_COUNT; grain += 1) {
      const angle = random() * Math.PI * 2;
      const distance = mix(0.7, 1.55, Math.sqrt(random())) * spread;
      add([Math.cos(angle) * distance, Math.sin(angle) * distance * 0.85, (random() - 0.5) * 2.2], 0.0025 + random() ** 4 * 0.009, random() * 0.98, 0.7, grain < DUST ? 0.2 + random() * 0.4 : 0);
    }
    const links = [...straight, ...curved];
    return {
      places,
      traits,
      edges: Uint16Array.from(links.flatMap((item) => item.slice(0, 2))),
      bends: Float32Array.from(links.flatMap((item) => item.slice(2))),
      straight: straight.length,
    };
  }

  return { add, link, finish, at, depthOf, room: () => NODE_COUNT - count, size: () => count };
}

/** Recherche de voisins dans l'espace, par cases. */
export function createGrid(cell: number) {
  const cells = new Map<number, { index: number; place: Vec3 }[]>();
  const key = (x: number, y: number, z: number) => (x + 128) * 65536 + (y + 128) * 256 + z + 128;
  const slot = (value: number) => Math.floor(value / cell);
  return {
    add(index: number, place: Vec3) {
      const id = key(slot(place[0]), slot(place[1]), slot(place[2]));
      const list = cells.get(id);
      if (list) list.push({ index, place });
      else cells.set(id, [{ index, place }]);
    },
    /** Voisins à moins de `reach` (au plus une case), du plus proche au plus lointain. */
    near([x, y, z]: Vec3, reach: number) {
      const found: { index: number; gap: number }[] = [];
      const [i, j, k] = [slot(x), slot(y), slot(z)];
      for (let a = i - 1; a <= i + 1; a += 1) {
        for (let b = j - 1; b <= j + 1; b += 1) {
          for (let c = k - 1; c <= k + 1; c += 1) {
            for (const { index, place } of cells.get(key(a, b, c)) ?? []) {
              const gap = Math.hypot(place[0] - x, place[1] - y, place[2] - z);
              if (gap <= reach) found.push({ index, gap });
            }
          }
        }
      }
      return found.sort((p, q) => p.gap - q.gap);
    },
  };
}
