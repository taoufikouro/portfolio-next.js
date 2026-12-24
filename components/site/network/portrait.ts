import { createRandom } from "../random";
import { contours } from "./contours";
import { createDraft, createGrid, NODE_COUNT, type Network, type Vec3 } from "./draft";
import type { Photo } from "./photo";
import { clamp01, mix, smooth } from "./timeline";

export type { Photo } from "./photo";

// Portrait : la photo du profil redessinée par le réseau. Des lignes de
// neurones suivent les traits du visage, comme celles du cerveau suivent ses
// plis ; un neurone est gros dans l'ombre, fin dans la lumière, absent dans les
// reflets. Le fond de la photo est écarté, la silhouette reçoit du relief.
// Module pur, testé. La photo ne quitte pas le navigateur.

/** Neurones du visage, plus de la moitié du total. */
const FACE_NODES = 9400;
/** Ailleurs : écart des lignes et des neurones, en pixels de travail. */
const LINE_GAP = 2.45;
const BEAD_GAP = 1.75;

type Map2 = Float32Array;

/** Flou en boîte, trois passes : très proche d'un flou gaussien. */
function blur(source: Map2, width: number, height: number, radius: number): Map2 {
  let from = source;
  for (let pass = 0; pass < 3; pass += 1) {
    const across = new Float32Array(from.length);
    for (let y = 0; y < height; y += 1) {
      let sum = 0;
      for (let k = -radius; k <= radius; k += 1) sum += from[y * width + Math.min(width - 1, Math.max(0, k))];
      for (let x = 0; x < width; x += 1) {
        across[y * width + x] = sum / (2 * radius + 1);
        sum += from[y * width + Math.min(width - 1, x + radius + 1)] - from[y * width + Math.max(0, x - radius)];
      }
    }
    const down = new Float32Array(from.length);
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let k = -radius; k <= radius; k += 1) sum += across[Math.min(height - 1, Math.max(0, k)) * width + x];
      for (let y = 0; y < height; y += 1) {
        down[y * width + x] = sum / (2 * radius + 1);
        sum += across[Math.min(height - 1, y + radius + 1) * width + x] - across[Math.max(0, y - radius) * width + x];
      }
    }
    from = down;
  }
  return from;
}

/** Flou très léger (1, 2, 1) : ôte le grain sans effacer un trait d'un pixel. */
function soften(source: Map2, width: number, height: number): Map2 {
  const out = new Float32Array(source.length);
  for (let index = 0; index < out.length; index += 1) {
    const [x, y] = [index % width, Math.floor(index / width)];
    let sum = 0;
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) sum += source[Math.min(height - 1, Math.max(0, y + j)) * width + Math.min(width - 1, Math.max(0, x + i))] * (2 - Math.abs(i)) * (2 - Math.abs(j));
    }
    out[index] = sum / 16;
  }
  return out;
}

/**
 * Fils clairs et fins (monture de lunettes surtout) : trop minces pour que
 * les lignes les rendent, ils sont suivis un à un.
 */
function wiresOf(source: Map2, width: number, height: number, allowed: (x: number, y: number) => boolean): [number, number][][] {
  const calm = soften(source, width, height);
  const ridge = new Float32Array(calm.length);
  const turn = new Float32Array(calm.length);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const at = y * width + x;
      const a = calm[at + 1] + calm[at - 1] - 2 * calm[at];
      const c = calm[at + width] + calm[at - width] - 2 * calm[at];
      const b = (calm[at + width + 1] + calm[at - width - 1] - calm[at - width + 1] - calm[at + width - 1]) / 4;
      // Sens du fil : perpendiculaire à la plus forte courbure.
      turn[at] = 0.5 * Math.atan2(2 * b, a - c);
      const [nx, ny] = [-Math.sin(turn[at]) * 2.6, Math.cos(turn[at]) * 2.6];
      const side = (way: number) => calm[Math.min(height - 1, Math.max(0, Math.round(y + ny * way))) * width + Math.min(width - 1, Math.max(0, Math.round(x + nx * way)))];
      // Plus clair que ses deux côtés : un bord d'ombre ou un reflet large ne compte pas.
      ridge[at] = Math.max(0, calm[at] - Math.max(side(1), side(-1)));
    }
  }
  const taken = new Uint8Array(calm.length);
  const starts = [...ridge.keys()].filter((at) => ridge[at] > 0.05 && allowed(at % width, Math.floor(at / width))).sort((p, q) => ridge[q] - ridge[p]);
  const wires: [number, number][][] = [];
  for (const start of starts) {
    if (taken[start]) continue;
    const path = [start];
    for (const side of [1, -1]) {
      let at = start;
      let [dx, dy] = [Math.cos(turn[at]) * side, Math.sin(turn[at]) * side];
      let missed = 0;
      while (missed < 3 && path.length < 400) {
        // Le voisin le plus net vers l'avant.
        let [best, score] = [-1, -1];
        for (let j = -2; j <= 2; j += 1) {
          for (let i = -2; i <= 2; i += 1) {
            const long = Math.hypot(i, j);
            const next = at + j * width + i;
            if (long < 1.4 || next < 0 || next >= ridge.length || taken[next]) continue;
            const ahead = (i * dx + j * dy) / long;
            if (ahead < 0.72) continue;
            const along = Math.abs(Math.cos(turn[next]) * dx + Math.sin(turn[next]) * dy);
            const value = ridge[next] * ahead ** 2 * along ** 2;
            if (value > score) [best, score] = [next, value];
          }
        }
        if (best < 0 || !allowed(best % width, Math.floor(best / width)) || path.includes(best)) break;
        missed = ridge[best] < 0.018 ? missed + 1 : 0;
        const [i, j] = [(best % width) - (at % width), Math.floor(best / width) - Math.floor(at / width)];
        const long = Math.hypot(i, j);
        [dx, dy] = [dx * 0.55 + (i / long) * 0.45, dy * 0.55 + (j / long) * 0.45];
        const size = Math.hypot(dx, dy);
        [dx, dy] = [dx / size, dy / size];
        if (side === 1) path.push(best);
        else path.unshift(best);
        at = best;
      }
      for (let drop = 0; drop < missed; drop += 1) if (side === 1) path.pop();
      else path.shift();
    }
    for (const at of path) for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) taken[at + j * width + i] = 1;
    if (path.length < 24 || path.reduce((sum, at) => sum + ridge[at], 0) / path.length < 0.045) continue;
    const raw = path.map((at): [number, number] => [at % width, Math.floor(at / width)]);
    wires.push(raw.map((_, order) => {
      const near = raw.slice(Math.max(0, order - 2), order + 3);
      return [near.reduce((sum, [x]) => sum + x, 0) / near.length, near.reduce((sum, [, y]) => sum + y, 0) / near.length];
    }));
  }
  return wires;
}

/** Résout un petit système linéaire (pivot de Gauss) ; `columns` seconds membres à la suite. */
function solve(rows: number[][], size: number): number[][] {
  for (let pivot = 0; pivot < size; pivot += 1) {
    let best = pivot;
    for (let row = pivot + 1; row < size; row += 1) if (Math.abs(rows[row][pivot]) > Math.abs(rows[best][pivot])) best = row;
    [rows[pivot], rows[best]] = [rows[best], rows[pivot]];
    const head = rows[pivot][pivot] || 1e-9;
    rows[pivot] = rows[pivot].map((value) => value / head);
    rows.forEach((row, index) => {
      if (index === pivot) return;
      const share = row[pivot];
      if (share !== 0) rows[index] = row.map((value, column) => value - share * rows[pivot][column]);
    });
  }
  return rows.map((row) => row.slice(size));
}

/**
 * Silhouette (1 : la personne). Le fond d'un portrait est un dégradé : on
 * l'estime à partir des bords, puis on écarte tout ce qui lui ressemble et le touche.
 */
function silhouette({ width, height, pixels }: Photo): Map2 {
  const size = width * height;
  const mask = new Float32Array(size);
  let clear = 0;
  for (let index = 0; index < size; index += 1) if (pixels[index * 4 + 3] < 128) clear += 1;
  if (clear > size * 0.05) {
    // Photo détourée : la transparence donne la silhouette.
    for (let index = 0; index < size; index += 1) mask[index] = pixels[index * 4 + 3] / 255;
    return blur(mask, width, height, 1);
  }

  const colors = [0, 1, 2].map((channel) => blur(Float32Array.from({ length: size }, (_, index) => pixels[index * 4 + channel] / 255), width, height, 1));
  const basis = (index: number) => {
    const [x, y] = [((index % width) / width) * 2 - 1, (Math.floor(index / width) / height) * 2 - 1];
    return [1, x, y, x * x, x * y, y * y];
  };
  // Départ : la bande du haut, et les côtés au-dessus des épaules.
  let ground: number[] = [];
  for (let index = 0; index < size; index += 3) {
    const [x, y] = [index % width, Math.floor(index / width)];
    if (y < height * 0.035 || ((x < width * 0.06 || x > width * 0.94) && y < height * 0.45)) ground.push(index);
  }
  let reached = new Uint8Array(size);
  for (const allowed of [0.26, 0.2, 0.17]) {
    const rows = Array.from({ length: 6 }, () => new Array<number>(9).fill(0));
    for (const index of ground) {
      const terms = basis(index);
      const wanted = [...terms, ...colors.map((channel) => channel[index])];
      for (let row = 0; row < 6; row += 1) for (let column = 0; column < 9; column += 1) rows[row][column] += terms[row] * wanted[column];
    }
    for (let row = 0; row < 6; row += 1) rows[row][row] += ground.length * 1e-4;
    const fit = solve(rows, 6);
    const near = (index: number) => {
      const terms = basis(index);
      const off = colors.map((channel, at) => channel[index] - terms.reduce((sum, term, row) => sum + term * fit[row][at], 0));
      return Math.hypot(off[0], off[1], off[2]) < allowed;
    };
    reached = new Uint8Array(size);
    const queue: number[] = [];
    const enter = (index: number) => {
      if (reached[index] || !near(index)) return;
      reached[index] = 1;
      queue.push(index);
    };
    for (let x = 0; x < width; x += 1) enter(x);
    for (let y = 0; y < height; y += 1) {
      enter(y * width);
      enter(y * width + width - 1);
    }
    for (let head = 0; head < queue.length; head += 1) {
      const index = queue[head];
      const x = index % width;
      if (x > 0) enter(index - 1);
      if (x < width - 1) enter(index + 1);
      if (index >= width) enter(index - width);
      if (index < size - width) enter(index + width);
    }
    if (queue.length < size * 0.08) break;
    ground = queue.filter((_, order) => order % 3 === 0);
  }
  const share = reached.reduce((sum, value) => sum + value, 0) / size;
  for (let index = 0; index < size; index += 1) {
    if (share > 0.08 && share < 0.88) mask[index] = 1 - reached[index];
    else {
      // Fond trop chargé pour être suivi : un médaillon aux bords fondus.
      const [, x, y] = basis(index);
      mask[index] = 1 - smooth((Math.hypot(x, y * 0.95) - 0.72) / 0.3);
    }
  }
  // Petits trous et poussières : la silhouette est lissée.
  return blur(mask, width, height, 2).map((value) => smooth((value - 0.35) / 0.3));
}

/** Tête : du haut de la silhouette jusqu'à l'endroit où les épaules s'élargissent. */
function findHead(mask: Map2, width: number, height: number) {
  const rows = Array.from({ length: height }, (_, y) => {
    let [first, last] = [-1, -1];
    for (let x = 0; x < width; x += 1) {
      if (mask[y * width + x] < 0.5) continue;
      if (first < 0) first = x;
      last = x;
    }
    return { wide: first < 0 ? 0 : last - first + 1, middle: (first + last) / 2 };
  });
  const top = Math.max(0, rows.findIndex(({ wide }) => wide > width * 0.08));
  const until = Math.min(height, top + Math.round(height * 0.3));
  const skull = Math.max(...rows.slice(top, until).map(({ wide }) => wide), width * 0.1);
  let chin = top + Math.round(height * 0.2);
  while (chin < height * 0.75 && rows[chin].wide < skull * 1.35) chin += 1;
  const middles = rows.slice(top, chin).filter(({ wide }) => wide > 0).map(({ middle }) => middle).sort((a, b) => a - b);
  return { x: middles[middles.length >> 1] ?? width / 2, y: (top + chin) / 2, rx: Math.min(skull, width * 0.55) / 2, ry: Math.max(8, (chin - top) / 2) };
}

/**
 * Répartit `count` points selon l'ombre (`darkness`, 0 à 1) : chacun se place au
 * centre de la zone qu'il représente, jusqu'à l'équilibre (relaxation de Lloyd pondérée).
 */
function stipple(width: number, height: number, count: number, darkness: (x: number, y: number) => number, random: () => number) {
  // Quatre échantillons par pixel : l'écart entre deux points approche deux pixels.
  const samples: number[] = [];
  let peak = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = darkness(x, y);
      if (value <= 0) continue;
      peak = Math.max(peak, value);
      for (const [i, j] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) samples.push(x + i, y + j, value / 4);
    }
  }
  const total = samples.length / 3;
  let points: { x: number; y: number; weight: number }[] = [];
  if (total === 0) return points;
  for (let guard = 0; points.length < count && guard < count * 60; guard += 1) {
    const at = Math.floor(random() * total) * 3;
    if (random() * peak * 0.25 < samples[at + 2]) points.push({ x: samples[at] + random() * 0.5, y: samples[at + 1] + random() * 0.5, weight: 0 });
  }
  const cell = 2.5;
  const [columns, rows] = [Math.ceil(width / cell) + 2, Math.ceil(height / cell) + 2];
  for (let turn = 0; turn < 14; turn += 1) {
    const cells: number[][] = Array.from({ length: columns * rows }, () => []);
    points.forEach(({ x, y }, index) => cells[Math.floor(y / cell + 1) * columns + Math.floor(x / cell + 1)]?.push(index));
    const sums = new Float64Array(points.length * 3);
    for (let at = 0; at < samples.length; at += 3) {
      const [x, y, value] = [samples[at], samples[at + 1], samples[at + 2]];
      const [column, row] = [Math.floor(x / cell + 1), Math.floor(y / cell + 1)];
      let [best, gap] = [-1, Infinity];
      for (let reach = 1; best < 0 && reach < 6; reach += 1) {
        for (let j = Math.max(0, row - reach); j <= Math.min(rows - 1, row + reach); j += 1) {
          for (let i = Math.max(0, column - reach); i <= Math.min(columns - 1, column + reach); i += 1) {
            for (const index of cells[j * columns + i]) {
              const far = (points[index].x - x) ** 2 + (points[index].y - y) ** 2;
              if (far < gap) [best, gap] = [index, far];
            }
          }
        }
      }
      if (best < 0) continue;
      sums[best * 3] += x * value;
      sums[best * 3 + 1] += y * value;
      sums[best * 3 + 2] += value;
    }
    points = points.map((point, index) => {
      const weight = sums[index * 3 + 2];
      return weight > 0 ? { x: sums[index * 3] / weight, y: sums[index * 3 + 1] / weight, weight } : { ...point, weight: 0 };
    });
  }
  return points.filter(({ weight }) => weight > 0);
}

/** Photo ramenée à `width` × `height`, à partir d'un cadre de l'original (moyenne des pixels couverts). */
function resample(photo: Photo, frame: { left: number; top: number; wide: number; tall: number }, width: number, height: number): Photo {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const [stepX, stepY] = [frame.wide / width, frame.tall / height];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sum = [0, 0, 0, 0];
      for (let j = 0; j < 3; j += 1) {
        for (let i = 0; i < 3; i += 1) {
          const px = Math.min(photo.width - 1.001, Math.max(0, frame.left + (x + (i + 0.5) / 3) * stepX - 0.5));
          const py = Math.min(photo.height - 1.001, Math.max(0, frame.top + (y + (j + 0.5) / 3) * stepY - 0.5));
          const [u, v, at] = [px % 1, py % 1, (Math.floor(py) * photo.width + Math.floor(px)) * 4];
          for (let channel = 0; channel < 4; channel += 1) {
            const [a, b, c, d] = [photo.pixels[at + channel], photo.pixels[at + 4 + channel], photo.pixels[at + photo.width * 4 + channel], photo.pixels[at + photo.width * 4 + 4 + channel]];
            sum[channel] += (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
          }
        }
      }
      for (let channel = 0; channel < 4; channel += 1) pixels[(y * width + x) * 4 + channel] = sum[channel] / 9;
    }
  }
  return { width, height, pixels };
}

/** Largeur et hauteur de travail. */
const WIDTH = 320;
const HEIGHT = 400;

export function buildPortrait(photo: Photo): Network {
  const [width, height] = [WIDTH, HEIGHT];
  // Première lecture, d'ensemble : la silhouette et la tête.
  const whole = resample(photo, { left: 0, top: 0, wide: photo.width, tall: photo.height }, width, height);
  const figure = silhouette(whole);
  const found = findHead(figure, width, height);
  // Seconde lecture, cadrée sur le buste : le visage reçoit bien plus de neurones.
  const tall = Math.min(height, Math.max(height * 0.45, found.ry * 3.3));
  const crop = {
    tall,
    wide: tall * 0.8,
    left: Math.min(width - tall * 0.8, Math.max(0, found.x - tall * 0.4)),
    top: Math.min(height - tall, Math.max(0, found.y - found.ry - tall * 0.05)),
  };
  const zoom = tall / height;
  const [sx, sy] = [photo.width / width, photo.height / height];
  const { pixels } = resample(photo, { left: crop.left * sx, top: crop.top * sy, wide: crop.wide * sx, tall: crop.tall * sy }, width, height);
  const mask = new Float32Array(width * height);
  for (let index = 0; index < mask.length; index += 1) {
    const [x, y] = [Math.min(width - 1.001, crop.left + (index % width) * zoom), Math.min(height - 1.001, crop.top + Math.floor(index / width) * zoom)];
    const [u, v, at] = [x % 1, y % 1, Math.floor(y) * width + Math.floor(x)];
    mask[index] = (figure[at] * (1 - u) + figure[at + 1] * u) * (1 - v) + (figure[at + width] * (1 - u) + figure[at + width + 1] * u) * v;
  }
  const head = { x: (found.x - crop.left) / zoom, y: (found.y - crop.top) / zoom, rx: found.rx / zoom, ry: found.ry / zoom };
  const random = createRandom(1889);
  const draft = createDraft(random);
  const size = width * height;
  const raw = new Float32Array(size);
  for (let index = 0; index < size; index += 1) {
    const at = index * 4;
    raw[index] = (0.299 * pixels[at] + 0.587 * pixels[at + 1] + 0.114 * pixels[at + 2]) / 255;
  }
  const light = blur(raw, width, height, 1);
  const calm = soften(raw, width, height);
  /** 1 sur le visage, 0 loin de lui. */
  const faceAt = (x: number, y: number) => 1 - smooth((Math.hypot((x - head.x) / head.rx, (y - head.y) / head.ry) - 0.85) / 0.5);

  // Contraste local, dans la silhouette seulement : les traits d'un visage sombre ou très clair ressortent autant.
  const cover = blur(mask, width, height, 16);
  const mean = blur(light.map((value, index) => value * mask[index]), width, height, 16);
  const square = blur(light.map((value, index) => value * value * mask[index]), width, height, 16);
  const shade = new Float32Array(size);
  // Détails fins (montures, paupières, rayures) : l'écart à un léger flou, renforcé.
  const fine = blur(raw, width, height, 2);
  const inside = [...light].filter((_, index) => mask[index] > 0.5 && index % 3 === 0).sort((a, b) => a - b);
  const [low, high] = [inside[Math.floor(inside.length * 0.02)] ?? 0, inside[Math.floor(inside.length * 0.97)] ?? 1];
  for (let index = 0; index < size; index += 1) {
    if (mask[index] < 0.02) continue;
    const weight = Math.max(0.05, cover[index]);
    const average = mean[index] / weight;
    const spread = Math.sqrt(Math.max(0, square[index] / weight - average * average));
    const local = clamp01(0.5 + (calm[index] - average) / (3.4 * spread + 0.05));
    const global = clamp01((raw[index] - low) / Math.max(0.1, high - low));
    const face = faceAt(index % width, Math.floor(index / width));
    // Ombre : 0 en pleine lumière, 1 dans le noir.
    const tone = mix(global ** 0.72 * 0.72 + local * 0.28, global ** 0.74 * 0.78 + local * 0.2, face);
    shade[index] = clamp01(1 - tone - (calm[index] - fine[index]) * mix(1.8, 2.2, face));
  }

  // Les fils se détachent : rien d'autre ne pousse contre eux.
  // Cherchés à hauteur des yeux seulement : plus bas, un reflet sur la joue ou la lèvre passerait pour un fil.
  const besideEyes = (x: number, y: number) => {
    const [across, down] = [(x - head.x) / head.rx, (y - head.y) / head.ry];
    return Math.abs(across) < 0.93 && down > -0.45 && down < 0.14 && mask[Math.floor(y) * width + Math.floor(x)] > 0.98;
  };
  const wires = wiresOf(raw, width, height, besideEyes);
  for (const [x, y] of wires.flat()) {
    for (let j = -2; j <= 2; j += 1) {
      for (let i = -2; i <= 2; i += 1) if (Math.hypot(i, j) < 2) shade[(Math.round(y) + j) * width + Math.round(x) + i] *= 0.25;
    }
  }

  const sample = (map: Map2, x: number, y: number) => {
    const [px, py] = [Math.min(width - 1.001, Math.max(0, x)), Math.min(height - 1.001, Math.max(0, y))];
    const [i, j] = [Math.floor(px), Math.floor(py)];
    const [u, v, at] = [px - i, py - j, j * width + i];
    return (map[at] * (1 - u) + map[at + 1] * u) * (1 - v) + (map[at + width] * (1 - u) + map[at + width + 1] * u) * v;
  };

  // Relief : bombé vers le milieu de la silhouette, la tête en avant, et un peu de modelé tiré de la lumière.
  const dome = blur(mask, width, height, 26);
  const model = blur(light, width, height, 5);
  const relief = new Float32Array(size);
  for (let index = 0; index < size; index += 1) {
    const [x, y] = [index % width, Math.floor(index / width)];
    const round = Math.sqrt(Math.max(0, 1 - Math.min(1, ((x - head.x) / (head.rx * 1.08)) ** 2 + ((y - head.y) / (head.ry * 1.1)) ** 2)));
    relief[index] = 0.42 + smooth(dome[index]) * 0.16 + round * 0.3 + (model[index] - 0.5) * 0.09;
  }
  const heights = blur(relief, width, height, 3);

  // Sens des lignes : le long des traits (tenseur de structure), et le long du relief là où l'image est unie.
  const [xx, xy, yy] = [new Float32Array(size), new Float32Array(size), new Float32Array(size)];
  const guide = blur(shade, width, height, 1);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const [gx, gy] = [guide[index + 1] - guide[index - 1], guide[index + width] - guide[index - width]];
      const [hx, hy] = [(heights[index + 1] - heights[index - 1]) * 0.9, (heights[index + width] - heights[index - width]) * 0.9 + 0.004];
      xx[index] = gx * gx + hx * hx;
      xy[index] = gx * gy + hx * hy;
      yy[index] = gy * gy + hy * hy;
    }
  }
  const [sxx, sxy, syy] = [xx, xy, yy].map((map) => {
    // Le visage demande des lignes plus fidèles aux petits traits que les vêtements.
    const [fineMap, wideMap] = [blur(map, width, height, 2), blur(map, width, height, 3)];
    return wideMap.map((value, index) => mix(value, fineMap[index], faceAt(index % width, Math.floor(index / width))));
  });
  const heading = (x: number, y: number): [number, number] => {
    const [a, b, c] = [sample(sxx, x, y), sample(sxy, x, y), sample(syy, x, y)];
    const angle = 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2;
    return [Math.cos(angle), Math.sin(angle)];
  };

  /** Le bas et les côtés de la photo ne sont pas coupés net : le réseau s'y effiloche. */
  const holds = (x: number, y: number) => smooth((height - y) / (height * 0.16)) * smooth(Math.min(x, width - x) / (width * 0.05));
  const worldOf = (x: number, y: number, lift = 0): Vec3 => [(x / width) * 2 - 1, 1.25 - (y / height) * 2.5, sample(heights, x, y) + lift];
  const rankOf = (x: number, y: number) => clamp01(Math.hypot((x - width / 2) / width, (height - y) / height) / 1.12);
  const pixel = 2 / width;

  const grid = createGrid(LINE_GAP * 2.2);
  const visible = (x: number, y: number) => !onFace(x, y) && x > 1 && y > 1 && x < width - 2 && y < height - 2 && sample(mask, x, y) > 0.45;
  /** Écart des lignes : plus lâche dans les lumières. */
  const gapAt = (x: number, y: number) => LINE_GAP * mix(1.25, 0.95, sample(shade, x, y));
  /** Le visage est pointillé, le reste est dessiné en lignes. */
  const onFace = (x: number, y: number) => faceAt(x, y) > 0.5;

  const big: number[] = [];
  /** `rim` : contour de la silhouette ; `wire` : fil fin ; `fold` : ligne du dessin. */
  type Kind = "rim" | "wire" | "fold";
  const plant = (x: number, y: number, kind: Kind): number => {
    const rim = kind === "rim";
    const dark = kind === "wire" ? 0.85 : clamp01(sample(shade, x, y));
    const face = faceAt(x, y);
    const hold = holds(x, y);
    // En s'effilochant, les neurones glissent et s'espacent.
    const stray = (1 - hold) ** 2 * 16;
    const [px, py] = [x + (random() - 0.5) * stray, y + random() * stray * 1.4];
    const spot = worldOf(px, py);
    const hub = kind !== "wire" && random() < (rim ? 0.035 : (1 - face) * 0.006 * (0.3 + dark)) && big.every((other) => Math.hypot(draft.at(other)[0] - spot[0], draft.at(other)[1] - spot[1]) > 0.075);
    const body = kind === "wire" ? 0.62 : 0.22 + 1.18 * dark ** 1.35;
    const index = draft.add(
      spot,
      (hub ? 2.1 + random() ** 2 * 2.7 : rim ? Math.max(body, 0.85) : body) * pixel,
      rankOf(x, y),
      hub ? Math.round(random()) : 0.45 + 0.55 * smooth(dark * 1.5),
      (hub ? 1 : rim ? 0.95 : smooth((dark - 0.03) / 0.3)) * smooth(hold * 1.8) || 0.001,
    );
    if (hub) big.push(index);
    return index;
  };

  /** Une ligne de neurones, déjà espacée. */
  const string = (path: [number, number][], kind: Kind) => {
    const beads = path.map(([x, y]) => (holds(x, y) < random() * 0.55 ? -1 : plant(x, y, kind)));
    beads.forEach((index, order) => {
      if (index < 0) return;
      const [x, y] = path[order];
      grid.add(index, [x, y, 0]);
      const before = order > 0 ? beads[order - 1] : -1;
      const dark = sample(shade, x, y);
      if (before >= 0) draft.link(before, index, kind !== "fold" ? 0.8 : (0.1 + 0.6 * dark) * holds(x, y));
    });
  };

  // Le contour de la silhouette d'abord : il tient le portrait sur un fond clair.
  const budget = NODE_COUNT - 620;
  const field = { left: 0, top: 0, cell: 1, columns: width, rows: height, values: mask };
  for (const line of contours(field, 0.5)) {
    if (line.length < 90) continue;
    const path: [number, number][] = [];
    let walked = BEAD_GAP;
    line.forEach(([x, y], order) => {
      const [px, py] = line[Math.max(0, order - 1)];
      walked += Math.hypot(x - px, y - py);
      if (walked < BEAD_GAP * 1.05 || !(x > 2 && y > 2 && x < width - 3 && y < height - 3)) return;
      walked = 0;
      path.push([x, y]);
    });
    // Le tracé saute là où la photo est coupée : pas de liaison à travers le portrait.
    let run: [number, number][] = [];
    for (const point of path) {
      const last = run[run.length - 1];
      if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) > BEAD_GAP * 4) {
        string(run, "rim");
        run = [];
      }
      run.push(point);
    }
    if (run.length > 1) string(run, "rim");
  }

  for (const wire of wires) string(wire, "wire");

  // Le visage : chaque neurone porte la même part d'ombre, donc le ton de la photo est respecté partout.
  const face = stipple(width, height, FACE_NODES, (x, y) => (onFace(x, y) && mask[y * width + x] > 0.4 && shade[y * width + x] > 0.1 ? shade[y * width + x] : 0), random);
  const near = createGrid(4);
  const skin = face.map(({ x, y, weight }) => {
    const dark = sample(shade, x, y);
    const index = draft.add(worldOf(x, y), Math.max(0.3, Math.sqrt(weight / Math.PI) * 0.98) * pixel, rankOf(x, y), 0.55 + 0.45 * smooth(dark * 1.4), smooth((dark - 0.02) / 0.16) || 0.001);
    near.add(index, [x, y, 0]);
    return { index, x, y, dark };
  });
  const spots = new Map(skin.map((spot) => [spot.index, spot]));
  for (const { index, x, y, dark } of skin) {
    // Relié au voisin qui prolonge le trait.
    const [dx, dy] = heading(x, y);
    for (const side of [1, -1]) {
      let [best, score] = [-1, 0.4];
      for (const { index: other, gap } of near.near([x, y, 0], 4).slice(1, 9)) {
        const spot = spots.get(other);
        if (!spot) continue;
        const ahead = (((spot.x - x) * dx + (spot.y - y) * dy) * side) / gap;
        const value = ahead - gap * 0.12;
        if (value > score) [best, score] = [other, value];
      }
      if (best >= 0 && (side === 1 || random() < 0.3)) draft.link(index, best, 0.14 + 0.5 * dark);
    }
  }

  // Le costume, en lignes.
  for (let attempt = 0; attempt < 60000 && draft.size() < budget - 90; attempt += 1) {
    const [x0, y0] = [random() * width, random() * height];
    if (!visible(x0, y0) || sample(shade, x0, y0) < 0.05 || grid.near([x0, y0, 0], gapAt(x0, y0) * 0.95).length > 0) continue;
    const path: [number, number][] = [[x0, y0]];
    for (const side of [1, -1]) {
      let [x, y] = [x0, y0];
      let [dx, dy] = heading(x, y);
      [dx, dy] = [dx * side, dy * side];
      for (let walked = 0; walked < 44; walked += 1) {
        const [hx, hy] = heading(x, y);
        const way = hx * dx + hy * dy < 0 ? -1 : 1;
        if (Math.abs(hx * dx + hy * dy) < 0.35) break;
        [dx, dy] = [hx * way, hy * way];
        [x, y] = [x + dx * BEAD_GAP, y + dy * BEAD_GAP];
        if (!visible(x, y) || sample(shade, x, y) < 0.035 || grid.near([x, y, 0], gapAt(x, y) * 0.78).length > 0) break;
        if (path.some(([px, py], order) => (side === 1 ? path.length - order : order + 1) > 2 && Math.hypot(px - x, py - y) < BEAD_GAP * 0.9)) break;
        if (side === 1) path.push([x, y]);
        else path.unshift([x, y]);
      }
    }
    if (path.length >= 2) string(path, "fold");
  }

  // D'une ligne à l'autre, comme entre les plis du cerveau.
  const placed = draft.size();
  const flat = createGrid(0.045);
  for (let index = 0; index < placed; index += 1) flat.add(index, [draft.at(index)[0], draft.at(index)[1], 0]);
  for (let index = 0; index < placed; index += 5) {
    const [x, y] = draft.at(index);
    const other = flat.near([x, y, 0], 0.03).find(({ gap }) => gap > 0.014);
    if (other) draft.link(index, other.index, 0.2);
  }
  // De longues fibres courent d'un gros neurone à l'autre et débordent de la silhouette.
  for (let arc = 0; arc < 150 && big.length > 4; arc += 1) {
    const [a, b] = [big[Math.floor(random() * big.length)], big[Math.floor(random() * big.length)]];
    const [p, q] = [draft.at(a), draft.at(b)];
    const apart = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (apart < 0.12 || apart > 0.75) continue;
    const [mx, my] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const crossesFace = faceAt(((mx + 1) / 2) * width, ((1.25 - my) / 2.5) * height) > 0.4;
    if (crossesFace && random() < 0.85) continue;
    const out = Math.hypot(mx, my) || 1;
    draft.link(a, b, 0.42, [(mx / out) * apart * 0.32, (my / out) * apart * 0.32 + 0.03, 0.08]);
  }
  return draft.finish(1.12);
}
