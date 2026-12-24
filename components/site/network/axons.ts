import { createRandom } from "../random";
import type { Network } from "./draft";
import type { Title, TitleSource } from "./lettering";

// Fibres qui relient le cerveau aux lettres du titre. Module pur, testé.

/** Fibres du cerveau vers les lettres : source et cible (numérotée à la suite des neurones du réseau), courbure. */
export function buildAxons(brain: Pick<Network, "places" | "traits">, title: Pick<Title, "doors" | "places" | "fields">, sources: readonly TitleSource[], offset: number): { edges: Uint16Array; bends: Float32Array } {
  const random = createRandom(4099);
  // Les gros neurones de l'écorce, du côté visible.
  const crests: number[] = [];
  for (let index = 0; index < brain.places.length / 4; index += 1) {
    if (brain.places[index * 4 + 3] > 0.0128 && brain.traits[index * 4 + 3] === 1 && brain.places[index * 4 + 2] > 0) crests.push(index);
  }
  const edges: number[] = [];
  const bends: number[] = [];
  title.doors.forEach((entries, block) => {
    // Le bloc de gauche reçoit le signal par sa droite : il part du côté gauche du cerveau.
    const side = sources[block] === "right" ? -1 : sources[block] === "left" ? 1 : 0;
    const near = crests.filter((index) => (side === 0 ? brain.places[index * 4 + 1] > 0.2 : brain.places[index * 4] * side > 0.25));
    if (near.length === 0) return;
    entries.forEach((entry) => {
      const candidates = Array.from({ length: 6 }, () => near[Math.floor(random() * near.length)]);
      // Titre au-dessus du cerveau : des fibres presque parallèles, qui se croisent peu.
      const across = (title.places[entry * 4] / title.fields[block].wide) * 2 - 1;
      const source = side === 0 ? candidates.reduce((a, b) => (Math.abs(brain.places[b * 4] - across) < Math.abs(brain.places[a * 4] - across) ? b : a)) : candidates[0];
      edges.push(source, offset + entry);
      bends.push((random() - 0.5) * 0.2, 0.1 + random() * 0.32, 0.1 + random() * 0.3, 0.3 + random() * 0.35);
    });
  });
  return { edges: Uint16Array.from(edges), bends: Float32Array.from(bends) };
}
