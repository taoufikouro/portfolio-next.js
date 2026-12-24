import { createRandom } from "../random";
import { contours, type Field, type Point } from "./contours";
import { createGrid, NODE_COUNT, TABLE_HEIGHT, TABLE_WIDTH } from "./draft";
import { ASCENT, DESCENT, GLYPHS, KERNING } from "./glyphs";
import { LETTER_DEPTH, LETTER_SPAN } from "./signal";
import { clamp01 } from "./timeline";

// Le titre professionnel écrit en neurones. Chaque lettre est bâtie comme un
// pli du cerveau : une ligne de neurones suit son contour, d'autres la doublent
// à l'intérieur jusqu'à son axe, des liaisons les relient, de gros neurones
// tiennent les angles. Module pur, testé.
// Repère d'un bloc : le cadratin, origine en haut à gauche, y vers le bas, z vers le lecteur.

/** Neurones du titre, au plus. */
const MAX_LETTERS = TABLE_WIDTH * TABLE_HEIGHT;
const MAX_LINKS = 14000;
/** Réglages de `.hero-block` (site.css). */
const TRACKING = -0.04;
const LINE_HEIGHT = 0.84;
/** Côté d'une case du champ de distance, en cadratins. */
const CELL = 0.0125;
/** Distance couverte par la texture du champ, de part et d'autre du contour. */
const FIELD_REACH = 0.05;
const MARGIN = 0.06;

/** D'où vient le signal : le bord du bloc le plus proche du cerveau, ou son milieu. */
export type TitleSource = "left" | "right" | "center";
/** Un bloc du titre : `width` en cadratins, `size` est la taille du texte en pixels. */
export type TitleBlock = { lines: string[]; align: "left" | "right" | "center"; from: TitleSource; width: number; size: number };

/** Intérieur des lettres d'un bloc : distance au contour, 128 sur le contour, davantage dedans. */
export type TitleField = { wide: number; from: TitleSource; left: number; top: number; width: number; height: number; columns: number; rows: number; data: Uint8Array };

export type Title = {
  count: number;
  /** Par neurone : x, y, z, rayon. Même rangement que les formations. */
  places: Float32Array;
  /** Par neurone : rang dans la propagation, encre, présence, numéro du bloc. */
  traits: Float32Array;
  /** Liaisons, dans le sens du signal ; numéros à la suite de ceux du réseau. */
  edges: Uint16Array;
  bends: Float32Array;
  straight: number;
  fields: TitleField[];
  /** Neurones où arrivent les fibres du cerveau, bloc par bloc, du plus proche au plus lointain. */
  doors: number[][];
};

type Loop = { points: Point[]; corners: Set<number> };

const kerning = new Map<string, number>();
for (const [value, pairs] of KERNING) {
  for (let index = 0; index < pairs.length; index += 2) kerning.set(pairs.slice(index, index + 2), value / 1000);
}

/** Le texte tel que l'écrit la page, en capitales ; `null` si un caractère n'a pas de tracé. */
export function writable(text: string): string | null {
  const caps = text.toUpperCase().replace(/'/g, "’").replace(/\u00a0/g, " ");
  return [...caps].every((letter) => letter === " " || letter in GLYPHS) ? caps : null;
}

/** Tracé en points, dans le repère de la page ; les angles vifs sont signalés. */
export function outline(letter: string): Loop[] {
  const loops: Loop[] = [];
  let points: Point[] = [];
  for (const [, command, numbers] of GLYPHS[letter][1].matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const at = numbers.split(",").map((value) => Number(value) / 1000);
    if (command === "M") points = [[at[0], -at[1]]];
    else if (command === "L") points.push([at[0], -at[1]]);
    else if (command === "Q") {
      const [x, y] = points[points.length - 1];
      for (let step = 1; step <= 8; step += 1) {
        const t = step / 8;
        const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
        points.push([a * x + b * at[0] + c * at[2], -(b * at[1] + c * at[3]) + a * y]);
      }
    } else {
      const clean = points.filter(([x, y], index) => {
        const [px, py] = points[(index + points.length - 1) % points.length];
        return Math.hypot(x - px, y - py) > 1e-4;
      });
      const corners = new Set<number>();
      clean.forEach(([x, y], index) => {
        const [px, py] = clean[(index + clean.length - 1) % clean.length];
        const [nx, ny] = clean[(index + 1) % clean.length];
        const turn = Math.atan2((x - px) * (ny - y) - (y - py) * (nx - x), (x - px) * (nx - x) + (y - py) * (ny - y));
        if (Math.abs(turn) > 0.6) corners.add(index);
      });
      loops.push({ points: clean, corners });
    }
  }
  return loops;
}

/** Distance signée au contour, positive à l'intérieur. */
function distanceField(loops: Loop[]): Field {
  const all = loops.flatMap(({ points }) => points);
  const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
  const [left, top] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
  const columns = Math.ceil((Math.max(...xs) + MARGIN - left) / CELL) + 1;
  const rows = Math.ceil((Math.max(...ys) + MARGIN - top) / CELL) + 1;
  const sides = loops.flatMap(({ points }) => points.map((point, index) => [...point, ...points[(index + 1) % points.length]]));
  const values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [x, y] = [left + column * CELL, top + row * CELL];
      let nearest = 9;
      let inside = false;
      for (const [ax, ay, bx, by] of sides) {
        const [dx, dy] = [bx - ax, by - ay];
        const t = clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
        const [ex, ey] = [ax + dx * t - x, ay + dy * t - y];
        nearest = Math.min(nearest, ex * ex + ey * ey);
        if (ay > y !== by > y && x < ax + ((y - ay) / dy) * dx) inside = !inside;
      }
      values[row * columns + column] = Math.sqrt(nearest) * (inside ? 1 : -1);
    }
  }
  return { left, top, cell: CELL, columns, rows, values };
}

const lengthOf = (points: Point[]) => points.reduce((sum, [x, y], index) => sum + Math.hypot(points[(index + 1) % points.length][0] - x, points[(index + 1) % points.length][1] - y), 0);

/** Place des points à intervalle régulier le long d'une ligne fermée, et exactement sur ses angles. */
function beads({ points, corners }: Loop, spacing: number): { place: Point; corner: boolean }[] {
  const stops = corners.size > 0 ? [...corners].sort((a, b) => a - b) : [0];
  return stops.flatMap((start, order) => {
    const end = stops[(order + 1) % stops.length] + (order + 1 === stops.length ? points.length : 0);
    const run = Array.from({ length: end - start + 1 }, (_, index) => points[(start + index) % points.length]);
    const marks = [0];
    for (let index = 1; index < run.length; index += 1) marks.push(marks[index - 1] + Math.hypot(run[index][0] - run[index - 1][0], run[index][1] - run[index - 1][1]));
    const total = marks[marks.length - 1];
    const count = Math.max(1, Math.round(total / spacing));
    let segment = 1;
    return Array.from({ length: count }, (_, index) => {
      const goal = (index / count) * total;
      while (segment < marks.length - 1 && marks[segment] < goal) segment += 1;
      const t = (goal - marks[segment - 1]) / (marks[segment] - marks[segment - 1] || 1);
      const [a, b] = [run[segment - 1], run[segment]];
      return { place: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as Point, corner: index === 0 && corners.size > 0 };
    });
  });
}

/** Lettres d'une ligne et leur départ ; la largeur compte l'approche finale, comme la page. */
function setLine(text: string): { letters: { letter: string; x: number }[]; width: number } {
  const chars = [...text];
  const letters: { letter: string; x: number }[] = [];
  let x = 0;
  chars.forEach((letter, index) => {
    if (letter !== " ") letters.push({ letter, x });
    x += (letter === " " ? 0.206 : GLYPHS[letter][0] / 1000) + TRACKING + (kerning.get(letter + (chars[index + 1] ?? "")) ?? 0);
  });
  return { letters, width: x };
}

/** `null` si le titre contient un caractère sans tracé : la page garde alors son texte. */
export function buildTitle(blocks: readonly TitleBlock[]): Title | null {
  const written = blocks.map(({ lines }) => lines.map(writable));
  if (written.flat().some((line) => line === null)) return null;

  const random = createRandom(8191);
  const places = new Float32Array(MAX_LETTERS * 4);
  const traits = new Float32Array(MAX_LETTERS * 4);
  const straight: number[][] = [];
  const curved: number[][] = [];
  let count = 0;
  const fields: TitleField[] = [];
  const doors: number[][] = [];
  const shapes = new Map<string, { loops: Loop[]; field: Field; deepest: number }>();
  const shapeOf = (letter: string) => {
    let shape = shapes.get(letter);
    if (!shape) {
      const loops = outline(letter);
      const field = distanceField(loops);
      shape = { loops, field, deepest: field.values.reduce((a, b) => Math.max(a, b), 0) };
      shapes.set(letter, shape);
    }
    return shape;
  };

  const depthOf = (index: number) => traits[index * 4];
  const link = (a: number, b: number, presence: number, bend: [number, number, number] = [0, 0, 0]) => {
    if (a < 0 || b < 0 || a === b || straight.length + curved.length >= MAX_LINKS) return;
    const [from, to] = depthOf(a) <= depthOf(b) ? [a, b] : [b, a];
    (bend.some((value) => value !== 0) ? curved : straight).push([from, to, ...bend, presence]);
  };

  blocks.forEach((block, number) => {
    // Écart des neurones et des lignes : constant à l'écran, donc plus serré en cadratins dans un grand titre.
    const pixel = 1 / block.size;
    const spacing = Math.max(3.5, Math.min(7, block.size * 0.032)) * pixel;
    const rows = Math.max(4.4, Math.min(8.6, block.size * 0.036)) * pixel;
    /** Neurones plus fins dans un petit titre (mobile). */
    const fine = Math.max(0.58, Math.min(1, block.size / 170));
    /** Entre deux gros neurones. */
    const apart = Math.max(0.12, 30 * fine * pixel);
    const lines = (written[number] as string[]).map(setLine);
    const height = lines.length * LINE_HEIGHT;
    const rank = ([x]: Point) => {
      const t = block.from === "left" ? x / block.width : block.from === "right" ? 1 - x / block.width : Math.abs((x / block.width) * 2 - 1);
      return LETTER_DEPTH + LETTER_SPAN * clamp01(t);
    };
    const add = (place: Point, z: number, radius: number, ink: number, presence: number): number => {
      if (count >= MAX_LETTERS) return -1;
      places.set([...place, z, radius], count * 4);
      traits.set([rank(place), ink, presence, number], count * 4);
      count += 1;
      return count - 1;
    };

    const area = { left: -MARGIN - 0.02, top: -0.32, width: block.width + 2 * MARGIN + 0.04, height: height + 0.46 };
    const plate: TitleField = { ...area, wide: block.width, from: block.from, columns: Math.ceil(area.width / CELL), rows: Math.ceil(area.height / CELL), data: new Uint8Array(0) };
    plate.data = new Uint8Array(plate.columns * plate.rows);
    const entries: number[] = [];
    let before: { index: number; place: Point }[] = [];

    lines.forEach((line, order) => {
      const left = block.align === "right" ? block.width - line.width : block.align === "center" ? (block.width - line.width) / 2 : 0;
      const baseline = order * LINE_HEIGHT + (LINE_HEIGHT - (ASCENT - DESCENT) / 1000) / 2 + ASCENT / 1000;
      before = [];
      for (const { letter, x } of line.letters) {
        const { loops, field, deepest } = shapeOf(letter);
        const put = ([px, py]: Point): Point => [px + left + x, py + baseline];

        // Intérieur de la lettre, reporté dans la texture du bloc.
        for (let row = 0; row < plate.rows; row += 1) {
          for (let column = 0; column < plate.columns; column += 1) {
            const gx = (plate.left + ((column + 0.5) / plate.columns) * plate.width - left - x - field.left) / CELL;
            const gy = (plate.top + ((row + 0.5) / plate.rows) * plate.height - baseline - field.top) / CELL;
            const [i, j] = [Math.floor(gx), Math.floor(gy)];
            if (i < 0 || j < 0 || i >= field.columns - 1 || j >= field.rows - 1) continue;
            const [u, v, at] = [gx - i, gy - j, j * field.columns + i];
            const value = (field.values[at] * (1 - u) + field.values[at + 1] * u) * (1 - v) + (field.values[at + field.columns] * (1 - u) + field.values[at + field.columns + 1] * u) * v;
            const id = row * plate.columns + column;
            plate.data[id] = Math.max(plate.data[id], Math.round(clamp01(0.5 + value / FIELD_REACH / 2) * 255));
          }
        }

        const grid = createGrid(rows * 1.9);
        const rim: { index: number; place: Point }[] = [];
        /** Une ligne fermée de neurones. */
        const string = (line: { place: Point; corner: boolean }[], level: number) => {
          const placed = line.map(({ place, corner }) => {
            const at = put(place);
            const large = level === 0 && (corner ? random() < 0.6 : random() < 0.035) && rim.every((other) => places[other.index * 4 + 3] < 4 * fine * pixel || Math.hypot(other.place[0] - at[0], other.place[1] - at[1]) > apart);
            const size = large ? 4.4 + random() ** 2 * Math.min(6.5, block.size * 0.03) : level === 0 ? 2.05 : 1.35 + random() * 0.35;
            const index = add(at, large ? 0.012 : 0, size * fine * pixel, large ? (random() < 0.5 ? 1 : 0) : level === 0 ? 1 : 0.62, large || level === 0 ? 1 : 0.8);
            if (level === 0 && index >= 0) rim.push({ index, place: at });
            return { index, place: at };
          });
          placed.forEach(({ index, place }, step) => {
            link(placed[(step + placed.length - 1) % placed.length].index, index, level === 0 ? 1 : 0.62);
            // D'une ligne à la précédente, comme d'un pli du cerveau à l'autre.
            if (level > 0 && step % 3 === 0) {
              const outer = grid.near([place[0], place[1], 0], rows * 1.7).find((other) => !placed.some((bead) => bead.index === other.index));
              if (outer) link(index, outer.index, 0.42);
            }
          });
          for (const { index, place } of placed) if (index >= 0) grid.add(index, [place[0], place[1], 0]);
        };

        loops.forEach((loop) => string(beads(loop, spacing), 0));
        for (let level = 1; level * rows < deepest - pixel; level += 1) {
          for (const points of contours(field, level * rows)) {
            if (lengthOf(points) > spacing * 5) string(beads({ points, corners: new Set() }, spacing * 1.12), level);
          }
        }

        // Face arrière : la lettre a de l'épaisseur.
        for (const loop of loops) {
          const back = beads(loop, spacing * 2.2).map(({ place, corner }) => ({ corner, place: put(place), index: add(put(place), -0.085, 1.1 * fine * pixel, 0.3, 0.3) }));
          back.forEach(({ index, corner, place }, step) => {
            link(back[(step + back.length - 1) % back.length].index, index, 0.24);
            if (!corner && step % 5 !== 0) return;
            const front = rim.find((other) => Math.hypot(other.place[0] - place[0], other.place[1] - place[1]) < spacing);
            if (front) link(index, front.index, 0.34);
          });
        }

        // Synapses entre deux lettres voisines.
        const pairs = before
          .flatMap((a) => rim.map((b) => ({ a, b, gap: Math.hypot(a.place[0] - b.place[0], a.place[1] - b.place[1]) })))
          .filter(({ gap }) => gap < 0.3)
          .sort((p, q) => p.gap - q.gap);
        const taken: Point[] = [];
        for (const { a, b, gap } of pairs) {
          if (taken.length === 3) break;
          if (taken.some(([, y]) => Math.abs(y - a.place[1]) < 0.17)) continue;
          taken.push(a.place);
          link(a.index, b.index, 0.75, [0, 0, 0.05 + gap * 0.3]);
        }
        entries.push(...[...rim].sort(() => random() - 0.5).slice(0, 3).map(({ index }) => index));
        before = rim;
      }
    });
    fields.push(plate);
    doors.push(entries.sort((a, b) => depthOf(a) - depthOf(b)));
  });

  const links = [...straight, ...curved];
  return {
    count,
    places,
    traits,
    edges: Uint16Array.from(links.flatMap(([from, to]) => [from + NODE_COUNT, to + NODE_COUNT])),
    bends: Float32Array.from(links.flatMap((item) => item.slice(2))),
    straight: straight.length,
    fields,
    doors,
  };
}
