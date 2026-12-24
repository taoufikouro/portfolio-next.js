import { createRandom } from "../random";
import { buildBrain } from "./brain";
import { createDraft, createGrid, type Draft, type Network, type Vec3 } from "./draft";

// Formations : les mêmes neurones, câblés autrement selon la page ou la
// section. Chacune est une architecture réelle, lisible dans son dessin.
// Module pur. Coordonnées sans unité (environ ±1 en largeur, ±1,3 en hauteur) ;
// le rendu les met à l'échelle de l'emplacement (`NetworkSlot`).

export { MAX_EDGES, NODE_COUNT, TABLE_HEIGHT, TABLE_WIDTH, type Network } from "./draft";

export const FORMATION_NAMES = ["scatter", "brain", "model", "halo", "convolution", "sequence", "mesh", "graph", "attention", "broken"] as const;
export type BuiltName = (typeof FORMATION_NAMES)[number];
/** `portrait` se construit à part, à partir de la photo du profil (`portrait.ts`). */
export type FormationName = BuiltName | "portrait";
/** Une couche de la carte graphique par formation. */
export const LAYERS: readonly FormationName[] = [...FORMATION_NAMES, "portrait"];

const GOLDEN = 2.399963;
const TURN = Math.PI * 2;

/** Point `index` sur `count`, répartis également sur une sphère de rayon 1. */
function onSphere(index: number, count: number): Vec3 {
  const y = 1 - (2 * (index + 0.5)) / count;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(index * GOLDEN) * r, y, Math.sin(index * GOLDEN) * r];
}

const BUILDERS: Record<BuiltName, (draft: Draft, random: () => number) => void> = {
  // Neurones dispersés, sans liaison (point de départ de l'assemblage).
  scatter: (draft, random) => {
    while (draft.size() < 8192) {
      const angle = random() * TURN;
      const distance = 0.5 + random() * 3;
      draft.add([Math.cos(angle) * distance * 1.3, Math.sin(angle) * distance * 0.75, (random() - 0.5) * 2.4], 0.004 + random() ** 4 * 0.03, random(), random() < 0.75 ? 0.8 : 0, 0.6);
    }
  },

  brain: buildBrain,

  // Réseau en couches, de gauche à droite comme sur un schéma : chaque couche
  // est un disque de neurones, relié à la suivante par des fibres.
  model: (draft, random) => {
    const layers = [320, 560, 800, 860, 640, 340, 44];
    const reach = [0.5, 0.74, 0.94, 0.98, 0.8, 0.52, 0.26];
    let before: { index: number; place: Vec3 }[] = [];
    layers.forEach((size, layer) => {
      const last = layer === layers.length - 1;
      const x = -1.08 + layer * 0.36;
      const plane = Array.from({ length: size }, (_, k) => {
        const [r, angle] = [Math.sqrt((k + 0.5) / size) * reach[layer], k * GOLDEN];
        // Lentille : le centre de chaque couche avance un peu.
        const place: Vec3 = [x + 0.03 * (1 - (r / reach[layer]) ** 2), Math.sin(angle) * r, Math.cos(angle) * r];
        const hub = last || random() < 0.03;
        return { index: draft.add(place, hub ? 0.013 + random() * 0.018 : 0.0046 + random() * 0.003, layer / 6, hub ? (last || random() < 0.5 ? 1 : 0) : 0.7, hub ? 1 : 0.85), place };
      });
      if (layer > 0) {
        for (const { index, place } of plane) {
          for (let k = 0; k < (last ? 7 : index % 3 === 0 ? 2 : 1); k += 1) {
            const scale = reach[layer - 1] / reach[layer];
            const [y, z] = [place[1] * scale + (random() - 0.5) * 0.5, place[2] * scale + (random() - 0.5) * 0.5];
            let [best, gap] = [before[0], 9];
            for (const source of before) {
              const apart = (source.place[1] - y) ** 2 + (source.place[2] - z) ** 2;
              if (apart < gap) [best, gap] = [source, apart];
            }
            draft.link(best.index, index, 0.1 + random() ** 2 * 0.34, [0, place[1] * 0.07, place[2] * 0.07]);
          }
        }
      }
      // Le bord du disque, pour que la couche se lise d'un coup d'œil.
      const rim = plane.filter(({ place }) => Math.hypot(place[1], place[2]) > reach[layer] * 0.95).sort((a, b) => Math.atan2(a.place[2], a.place[1]) - Math.atan2(b.place[2], b.place[1]));
      rim.forEach(({ index }, k) => draft.link(index, rim[(k + 1) % rim.length].index, 0.8));
      before = plane;
    });
  },

  // Couronne tressée autour du portrait (cadre 4 × 5) : le signal en fait le tour.
  halo: (draft, random) => {
    const [strands, beads] = [22, 250];
    for (let strand = 0; strand < strands; strand += 1) {
      const lane = strand / (strands - 1) - 0.5;
      const [phase, waves] = [random() * TURN, 3 + (strand % 4)];
      const first = draft.size();
      for (let bead = 0; bead < beads; bead += 1) {
        const angle = (bead / beads) * TURN - Math.PI / 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const wave = Math.sin(angle * waves + phase);
        const spread = 1.05 + lane * 0.22 + wave * 0.075;
        const hub = random() < 0.022;
        const place: Vec3 = [Math.sign(c) * Math.abs(c) ** 0.62 * spread, Math.sign(s) * Math.abs(s) ** 0.62 * 1.22 * spread, Math.cos(angle * waves + phase) * 0.22 + lane * 0.3];
        const index = draft.add(place, hub ? 0.012 + random() * 0.02 : 0.0042 + random() * 0.0026, bead / beads, hub ? Math.round(random()) : 0.75, 0.95);
        if (bead > 0) draft.link(index - 1, index, 0.75);
        if (strand > 0 && bead % 6 === strand % 6) draft.link(index - beads, index, 0.3);
      }
      draft.link(first, first + beads - 1, 0.75);
    }
  },

  // Réseau convolutif : des cartes de plus en plus petites, puis les sorties.
  // Chaque neurone ne voit qu'une fenêtre de la carte précédente.
  convolution: (draft, random) => {
    const sizes = [37, 32, 27, 22, 17, 12];
    let before = 0;
    sizes.forEach((size, plane) => {
      const start = draft.size();
      const gap = 0.045;
      const half = (size - 1) / 2;
      for (let row = 0; row < size; row += 1) {
        for (let column = 0; column < size; column += 1) {
          // Motif appris par la carte : des bandes et des anneaux.
          const pattern = Math.sin(Math.hypot(row - half, column - half) * (0.7 + plane * 0.12) + plane * 2) * Math.cos((row + column * (plane % 2 ? 1 : -1)) * 0.35);
          const lit = pattern > 0.35;
          const index = draft.add([-1.02 + plane * 0.36, (half - row) * gap, (column - half) * gap], lit ? 0.0095 + plane * 0.002 : 0.0048, plane / sizes.length, lit ? 0.95 : 0.45, lit ? 1 : 0.75);
          const edge = row === 0 || row === size - 1 || column === 0 || column === size - 1;
          if (column > 0) draft.link(index - 1, index, row === 0 || row === size - 1 ? 0.9 : 0.16);
          if (row > 0) draft.link(index - size, index, column === 0 || column === size - 1 ? 0.9 : 0.16);
          if (plane > 0 && (edge ? random() < 0.4 : random() < 0.6)) {
            const wide = size + 5;
            draft.link(before + (row + Math.floor(random() * 6)) * wide + column + Math.floor(random() * 6), index, 0.22 + (lit ? 0.2 : 0));
          }
        }
      }
      before = start;
    });
    for (let output = 0; output < 12; output += 1) {
      const index = draft.add([1.08, (5.5 - output) * 0.115, 0], 0.034, 1, output === 4 ? 1 : 0);
      for (let k = 0; k < 22; k += 1) draft.link(before + Math.floor(random() * 144), index, 0.3);
    }
  },

  // Réseau récurrent déplié : la même cellule, répétée d'étape en étape.
  sequence: (draft, random) => {
    const [steps, cell] = [62, 88];
    for (let step = 0; step < steps; step += 1) {
      const progress = step / (steps - 1);
      const size = 0.2 + progress ** 1.5 * 0.5 + Math.sin(progress * 13) * 0.045;
      for (let k = 0; k < cell; k += 1) {
        const angle = (k / cell) * TURN + progress * 2.6;
        const petal = 1 + 0.12 * Math.sin((k / cell) * TURN * 5 + progress * 5) * progress;
        const hub = random() < 0.02;
        const index = draft.add([Math.cos(angle) * size * petal, -1.08 + progress * 2.1, Math.sin(angle) * size * petal], hub ? 0.012 + random() * 0.017 : 0.0042 + progress * 0.0026, progress, hub ? Math.round(random()) : 0.7, 0.95);
        if (step === 0) continue;
        draft.link(index - cell, index, 0.55);
        if (k % 3 === 0) draft.link(index - cell - k + ((k + 3) % cell), index, 0.3);
        if (step % 6 === 0 && k > 0) draft.link(index - 1, index, 0.8);
      }
    }
  },

  // Sphère maillée autour d'un noyau, au centre de l'orbite des technologies.
  mesh: (draft, random) => {
    const grid = createGrid(0.09);
    const shell = 3600;
    for (let k = 0; k < shell; k += 1) {
      const [x, y, z] = onSphere(k, shell);
      const r = 1 + 0.035 * Math.sin(x * 7 + y * 5) * Math.cos(z * 6);
      const place: Vec3 = [x * r, y * r, z * r];
      const hub = random() < 0.03;
      grid.add(draft.add(place, hub ? 0.016 + random() * 0.022 : 0.006, (1 - y) / 2, hub ? Math.round(random()) : 0.7, 1, 1), place);
    }
    for (let k = 0; k < shell; k += 1) for (const { index } of grid.near(draft.at(k), 0.09).slice(1, 4)) draft.link(k, index, 0.5);
    for (let k = 0; k < 500; k += 1) {
      const [x, y, z] = onSphere(k, 500);
      const r = 0.42 * Math.cbrt(random());
      const index = draft.add([x * r, y * r, z * r], 0.008 + random() * 0.012, 0.5 - y * 0.2, 0.9);
      draft.link(index, Math.floor(((1 - y) / 2) * (shell - 60)) + Math.floor(random() * 60), 0.2);
    }
  },

  // Graphe de connaissances : un centre, des domaines, leurs notions.
  graph: (draft, random) => {
    const center = draft.add([0, 0, 0], 0.075, 0, 1);
    const hubs = Array.from({ length: 13 }, (_, k) => {
      const [x, y, z] = onSphere(k, 13);
      return draft.add([x * 0.8, y * 0.86, z * 0.8], 0.034 + random() * 0.026, 0.35, k % 3 === 0 ? 0 : 1);
    });
    for (const hub of hubs) draft.link(center, hub, 1, [random() * 0.2 - 0.1, random() * 0.2 - 0.1, 0]);
    hubs.forEach((hub, k) => {
      draft.link(hub, hubs[(k + 3) % hubs.length], 0.6, [0.1, 0.12, 0]);
      draft.link(hub, hubs[(k + 5) % hubs.length], 0.6, [-0.1, 0.1, 0.1]);
    });
    const notions = [center, ...hubs].map((hub, k) => {
      const [cx, cy, cz] = draft.at(hub);
      const count = k === 0 ? 520 : 330;
      const size = (k === 0 ? 0.36 : 0.3) * (0.8 + random() * 0.35);
      return Array.from({ length: count }, (_, n) => {
        const [x, y, z] = onSphere(n, count);
        const r = size * (random() < 0.7 ? 0.85 + random() * 0.15 : 0.3 + random() * 0.6);
        const index = draft.add([cx + x * r, cy + y * r, cz + z * r], random() < 0.03 ? 0.015 : 0.0042 + random() * 0.0028, k === 0 ? 0.18 : 0.62 + random() * 0.38, 0.75, 0.95);
        draft.link(hub, index, 0.22);
        return index;
      });
    });
    const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
    for (let k = 0; k < 420; k += 1) draft.link(pick(pick(notions)), pick(pick(notions)), 0.2, [(random() - 0.5) * 0.4, (random() - 0.5) * 0.4, (random() - 0.5) * 0.4]);
  },

  // Attention : des lignes de mots, chacun relié à ceux qui l'éclairent.
  // Quatre têtes, l'une derrière l'autre.
  attention: (draft, random) => {
    const [heads, rows, words] = [5, 11, 100];
    for (let head = 0; head < heads; head += 1) {
      const z = (head - 2) * 0.3;
      const start = draft.size();
      for (let row = 0; row < rows; row += 1) {
        // Les mots importants de la ligne : beaucoup de liens y mènent.
        const keys = Array.from({ length: 4 }, () => Math.floor(random() * words));
        for (let word = 0; word < words; word += 1) {
          const key = random() < 0.04;
          const index = draft.add([-1.04 + (word / (words - 1)) * 2.08, 1.12 - row * 0.224, z], key ? 0.012 + random() * 0.016 : 0.0052, row / (rows - 1), key ? Math.round(random()) : 0.75, 0.95);
          if (word > 0) draft.link(index - 1, index, 0.4);
          if (row === 0) continue;
          const above = start + (row - 1) * words;
          const source = random() < 0.6 ? keys[Math.floor(random() * 4)] : Math.min(words - 1, Math.max(0, word + Math.round((random() - 0.5) * 26)));
          draft.link(above + source, index, 0.2, [(word - source) * 0.0025, 0, 0.05]);
        }
      }
    }
  },

  // Page introuvable : le réseau est débranché, presque tout est tombé.
  broken: (draft, random) => {
    // Des fils pendent encore.
    for (let strand = 0; strand < 16; strand += 1) {
      const [x, z, beads] = [-0.9 + (strand / 15) * 1.8 + (random() - 0.5) * 0.1, (random() - 0.5) * 0.9, 10 + Math.floor(random() * 34)];
      for (let bead = 0; bead < beads; bead += 1) {
        const end = bead === beads - 1;
        const index = draft.add([x + Math.sin(bead * 0.11 + strand) * 0.045, 1.25 - bead * 0.036, z + Math.cos(bead * 0.1 + strand) * 0.03], end ? 0.022 + random() * 0.02 : 0.0065, bead / 60, end ? Math.round(random()) : 0.8);
        if (bead > 0) draft.link(index - 1, index, 0.8);
      }
    }
    // Le reste est en tas.
    const grid = createGrid(0.1);
    while (draft.size() < 6700) {
      const [angle, r] = [random() * TURN, Math.sqrt(random()) * (0.75 + random() * 0.55)];
      const [x, z] = [Math.cos(angle) * r, Math.sin(angle) * r * 0.8];
      const height = 0.3 * Math.exp(-((x * 1.7) ** 2) - (z * 1.8) ** 2) + 0.05 * Math.sin(x * 7 + 1) * Math.cos(z * 6);
      const big = random() < 0.07;
      const place: Vec3 = [x, -1.1 + Math.max(0, height) * random() ** 0.4, z];
      const index = draft.add(place, big ? 0.018 + random() * 0.028 : 0.006 + random() * 0.008, 0.6 + random() * 0.4, big ? Math.round(random()) : 0.8);
      const near = grid.near(place, 0.1)[0];
      if (near && random() < 0.4) draft.link(near.index, index, 0.4);
      grid.add(index, place);
    }
  },
};

/** Construit une formation, toujours la même pour un nom donné. */
export function buildFormation(name: BuiltName): Network {
  const random = createRandom(7 + FORMATION_NAMES.indexOf(name) * 101);
  const draft = createDraft(random);
  BUILDERS[name](draft, random);
  return draft.finish();
}
