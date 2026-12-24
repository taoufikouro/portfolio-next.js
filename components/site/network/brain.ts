import { createGrid, type Draft, type Vec3 } from "./draft";
import { clamp01 } from "./timeline";

// Cerveau : le volume est une réunion d'ellipsoïdes (lobes, cervelet, tronc),
// et les neurones s'alignent le long de ses plis. Les circonvolutions sont les
// lignes de niveau d'un bruit ; les suivre dessine le relief sans maillage.
// Repère : front à gauche (x < 0), haut (y > 0), un hémisphère de chaque côté de z = 0.

type Ellipsoid = readonly [center: Vec3, radii: Vec3];

const LOBES: readonly Ellipsoid[] = [
  [[-0.02, 0.2, 0.3], [0.92, 0.58, 0.36]],
  [[-0.52, 0.12, 0.28], [0.46, 0.5, 0.33]],
  [[0.58, 0.12, 0.27], [0.42, 0.44, 0.31]],
  [[0.12, 0.36, 0.29], [0.62, 0.42, 0.34]],
  [[-0.14, -0.24, 0.46], [0.5, 0.2, 0.2]],
  [[0.24, -0.16, 0.44], [0.4, 0.22, 0.2]],
];
const CEREBELLUM: Ellipsoid = [[0.58, -0.42, 0.25], [0.34, 0.24, 0.32]];
const STEM_TOP: Vec3 = [0.2, -0.2, 0];
const STEM_BASE: Vec3 = [0.32, -0.94, 0];

const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
const unit = (v: Vec3): Vec3 => {
  const size = length(v) || 1;
  return [v[0] / size, v[1] / size, v[2] / size];
};
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function ellipsoid([x, y, z]: Vec3, [center, radii]: Ellipsoid): number {
  const [a, b, c] = [(x - center[0]) / radii[0], (y - center[1]) / radii[1], (z - center[2]) / radii[2]];
  const near = Math.hypot(a, b, c);
  const slope = Math.hypot(a / radii[0], b / radii[1], c / radii[2]);
  return slope < 1e-6 ? -Math.min(...radii) : (near * (near - 1)) / slope;
}

/** Réunion adoucie de deux volumes. */
function blend(a: number, b: number, k: number): number {
  const h = clamp01(0.5 + (0.5 * (b - a)) / k);
  return b + (a - b) * h - k * h * (1 - h);
}

const cerebrum = ([x, y, z]: Vec3) => {
  const place: Vec3 = [x, y, Math.abs(z)];
  const volume = LOBES.reduce((sum, lobe) => blend(sum, ellipsoid(place, lobe), 0.1), 9);
  // Scissure : les deux hémisphères ne se touchent pas.
  return -blend(-volume, place[2] - 0.03, 0.05);
};
const cerebellum = ([x, y, z]: Vec3) => ellipsoid([x, y, Math.abs(z)], CEREBELLUM);

type Field = (place: Vec3) => number;

function normalOf(field: Field, [x, y, z]: Vec3): Vec3 {
  const e = 0.004;
  return unit([field([x + e, y, z]) - field([x - e, y, z]), field([x, y + e, z]) - field([x, y - e, z]), field([x, y, z + e]) - field([x, y, z - e])]);
}

/** Bruit de longueur d'onde presque constante : ses lignes de niveau ont l'écartement des sillons. */
function createFolds(random: () => number) {
  const waves = Array.from({ length: 16 }, () => {
    const direction = unit([random() - 0.5, random() - 0.5, random() - 0.5]);
    const pace = 14 + random() * 4;
    return [direction[0] * pace, direction[1] * pace, direction[2] * pace, random() * Math.PI * 2];
  });
  /** Valeur (environ ±1) et pente. */
  return ([x, y, z]: Vec3): [number, Vec3] => {
    let value = 0;
    const slope: Vec3 = [0, 0, 0];
    for (const [a, b, c, phase] of waves) {
      const angle = a * x + b * y + c * z + phase;
      value += Math.sin(angle);
      const cos = Math.cos(angle);
      slope[0] += cos * a;
      slope[1] += cos * b;
      slope[2] += cos * c;
    }
    return [value / 4, slope];
  };
}

export function buildBrain(draft: Draft, random: () => number) {
  const folds = createFolds(random);
  const depthAt = (place: Vec3) => clamp01(Math.hypot(place[0] - STEM_BASE[0], place[1] - STEM_BASE[1], place[2] * 0.7) / 1.95);
  const cortex: number[] = [];
  const crests: number[] = [];
  const inside = (place: Vec3) => cerebrum(place) < -0.015;
  const furrows = new Map<number, number>();
  /** Paroi entre les hémisphères, et haut du cervelet : cachés, donc pas dessinés. */
  const between = (place: Vec3) => Math.abs(place[2]) < 0.05 && cerebrum([place[0], place[1], 0.2]) < -0.02;

  /** Couvre une surface de lignes régulièrement espacées, qui suivent `along`. */
  function cover(field: Field, along: (place: Vec3, normal: Vec3) => Vec3, center: Vec3, reach: Vec3, spacing: number, step: number, budget: number, folded: boolean, hidden: (place: Vec3) => boolean) {
    const grid = createGrid(spacing * 1.7);
    /** Écart entre deux lignes : plus large sur l'hémisphère du fond, à peine visible. */
    const gap = (place: Vec3) => (place[2] < 0 ? spacing * 1.7 : spacing);
    const until = draft.size() + budget;
    /** Ramène un point sur la surface. */
    const settle = (place: Vec3, passes = 1): Vec3 => {
      let at = place;
      for (let pass = 0; pass < passes; pass += 1) {
        const [gap, n] = [field(at), normalOf(field, at)];
        at = [at[0] - n[0] * gap, at[1] - n[1] * gap, at[2] - n[2] * gap];
      }
      return at;
    };
    const plant = (place: Vec3): number => {
      const [level] = folded ? folds(place) : [Math.sin(place[1] * 58 + place[0] * 14), null];
      const furrow = Math.exp(-((level / 0.3) ** 2));
      const n = normalOf(field, place);
      const sink = furrow * (folded ? 0.045 : 0.014);
      const crest = folded && furrow < 0.15 && random() < 0.032 && crests.every((other) => distance(draft.at(other), place) > 0.075);
      const radius = crest ? 0.013 + random() ** 2 * 0.019 : 0.0032 + furrow * 0.0024 + random() * 0.0012;
      const index = draft.add([place[0] - n[0] * sink, place[1] - n[1] * sink, place[2] - n[2] * sink], radius, depthAt(place), crest ? (random() < 0.5 ? 1 : 0) : 0.35 + furrow * 0.65, crest ? 1 : 0.5 + furrow * 0.5, folded || place[2] < 0 ? 1 : 0);
      furrows.set(index, furrow);
      cortex.push(index);
      if (crest) crests.push(index);
      return index;
    };

    for (let attempt = 0; attempt < 16000 && draft.size() < until - 4; attempt += 1) {
      const toss: Vec3 = [center[0] + (random() * 2 - 1) * reach[0], center[1] + (random() * 2 - 1) * reach[1], (random() < 0.3 ? -1 : 1) * (center[2] + (random() * 2 - 1) * reach[2])];
      if (Math.abs(field(toss)) > 0.2) continue;
      const seed = settle(toss, 3);
      if (Math.abs(field(seed)) > 0.01 || hidden(seed) || grid.near(seed, gap(seed) * 0.9).length > 0) continue;
      // La ligne avance des deux côtés de son départ, jusqu'à une voisine ou jusqu'à se refermer.
      const path = [seed];
      let closed = false;
      for (const side of [1, -1]) {
        let place = seed;
        for (let walked = 0; walked < 70 && !closed; walked += 1) {
          const heading = along(place, normalOf(field, place));
          const next = settle([place[0] + heading[0] * step * side, place[1] + heading[1] * step * side, place[2] + heading[2] * step * side]);
          if (hidden(next) || Math.abs(field(next)) > 0.012 || grid.near(next, gap(next) * 0.62).length > 0) break;
          const recent = (at: number) => (side === 1 ? path.length - at : at + 1) < 5;
          const loop = path.findIndex((other, index) => !recent(index) && distance(other, next) < spacing * 0.62);
          if (loop >= 0) {
            closed = side === 1 && loop < 2;
            break;
          }
          if (side === 1) path.push(next);
          else path.unshift(next);
          place = next;
        }
      }
      if (path.length < 4 || draft.size() + path.length > until) continue;
      const beads = path.map(plant);
      beads.forEach((index, order) => {
        grid.add(index, path[order]);
        const before = order > 0 ? beads[order - 1] : closed ? beads[beads.length - 1] : index;
        draft.link(before, index, 0.6 + 0.4 * (furrows.get(index) ?? 0));
      });
    }
    return grid;
  }

  const alongFolds = (place: Vec3, normal: Vec3) => unit(cross(folds(place)[1], normal));
  const grid = cover(cerebrum, alongFolds, [0, 0.1, 0.3], [1.05, 0.85, 0.45], 0.04, 0.026, 6200, true, between);
  cover(cerebellum, (_, normal) => unit(cross([0.25, 1, 0], normal)), [0.58, -0.42, 0.25], [0.37, 0.28, 0.36], 0.03, 0.024, 1150, false, inside);

  // D'une circonvolution à l'autre.
  cortex.forEach((index, order) => {
    if (order % 3 !== 0) return;
    const other = grid.near(draft.at(index), 0.045).find((item) => item.gap > 0.03);
    if (other) draft.link(index, other.index, 0.26);
  });

  // Tronc cérébral : des faisceaux verticaux, d'où part le signal.
  const roots: number[] = [];
  for (let strand = 0; strand < 18; strand += 1) {
    const angle = (strand / 18) * Math.PI * 2;
    let previous = -1;
    for (let rung = 0; rung < 20; rung += 1) {
      const t = rung / 19;
      const wide = 0.06 + 0.045 * Math.sin(t * Math.PI) + 0.05 * t * t;
      const index = draft.add(
        [STEM_BASE[0] + (STEM_TOP[0] - STEM_BASE[0]) * t - 0.05 * Math.sin(t * Math.PI) + Math.cos(angle) * wide, STEM_BASE[1] + (STEM_TOP[1] - STEM_BASE[1]) * t, Math.sin(angle) * wide],
        0.0045 + random() * 0.002,
        t * 0.38,
        0.8,
        0.85,
      );
      if (previous >= 0) draft.link(previous, index, 0.7);
      previous = index;
    }
    roots.push(previous);
  }

  // Substance blanche : du tronc vers toute l'écorce, et de crête à crête.
  for (let fibre = 0; fibre < 520; fibre += 1) {
    const end = cortex[Math.floor(random() * cortex.length)];
    const [x, y, z] = draft.at(end);
    draft.link(roots[fibre % roots.length], end, 0.1, [-x * 0.12, 0.1 + y * 0.12, z * 0.25]);
  }
  for (let arc = 0; arc < 190 && crests.length > 1; arc += 1) {
    const [a, b] = [crests[Math.floor(random() * crests.length)], crests[Math.floor(random() * crests.length)]];
    const [p, q] = [draft.at(a), draft.at(b)];
    const apart = distance(p, q);
    if (p[2] * q[2] < 0 || apart > 0.75 || apart < 0.15) continue;
    // L'arc passe au-dessus de l'écorce.
    draft.link(a, b, 0.7, [(p[0] + q[0]) * 0.07, (p[1] + q[1]) * 0.07 + 0.02, Math.sign(p[2]) * apart * 0.3]);
  }
}
