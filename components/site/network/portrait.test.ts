import { describe, expect, it } from "vitest";

import { contours } from "./contours";
import { MAX_EDGES, NODE_COUNT } from "./formations";
import { buildPortrait, type Photo } from "./portrait";

type Shade = [number, number];

/** Photo d'essai : tête ovale, buste, deux yeux ; `backdrop` donne le fond (clarté, opacité). */
function sketch(width: number, height: number, backdrop: (x: number, y: number) => Shade): Photo {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const [x, y] = [column / width, row / height];
      const head = Math.hypot((x - 0.5) / 0.17, (y - 0.32) / 0.2) < 1;
      const body = y > 0.5 && Math.abs(x - 0.5) < 0.1 + (y - 0.5) * 1.2;
      const eye = Math.min(Math.hypot(x - 0.43, y - 0.3), Math.hypot(x - 0.57, y - 0.3)) < 0.022;
      const [light, alpha] = eye ? [20, 255] : head ? [135 + (x - 0.5) * 200, 255] : body ? [45, 255] : backdrop(x, y);
      pixels.set([light, light, light, alpha], (row * width + column) * 4);
    }
  }
  return { width, height, pixels };
}

/** Neurones visibles, avec leur place. */
function seen(network: ReturnType<typeof buildPortrait>) {
  return Array.from({ length: NODE_COUNT }, (_, index) => ({
    x: network.places[index * 4],
    y: network.places[index * 4 + 1],
    radius: network.places[index * 4 + 3],
    presence: network.traits[index * 4 + 2],
  })).filter(({ presence, radius }) => presence > 0.05 && radius > 0);
}

const PHOTOS: [string, Photo][] = [
  ["fond en dégradé", sketch(320, 400, (x, y) => [215 - y * 40 + x * 10, 255])],
  ["fond détouré", sketch(320, 400, () => [0, 0])],
  ["fond chargé", sketch(320, 400, (x, y) => [((Math.floor(x * 9) + Math.floor(y * 11)) % 2) * 160 + 40, 255])],
  ["photo unie", { width: 320, height: 400, pixels: new Uint8ClampedArray(320 * 400 * 4).fill(255) }],
];

describe("buildPortrait", () => {
  it.each(PHOTOS)("rend un réseau valide : %s", (_, photo) => {
    const network = buildPortrait(photo);
    expect(network.places.every(Number.isFinite)).toBe(true);
    expect(network.traits.every(Number.isFinite)).toBe(true);
    expect(network.bends.every(Number.isFinite)).toBe(true);
    expect(network.edges.length / 2).toBeLessThanOrEqual(MAX_EDGES);
    expect(network.edges.every((index) => index < NODE_COUNT)).toBe(true);
  }, 30000);

  it("concentre les neurones sur la personne, pas sur le fond", () => {
    const nodes = seen(buildPortrait(PHOTOS[0][1]));
    expect(nodes.length).toBeGreaterThan(6000);
    // Coins du haut : seulement quelques neurones épars.
    const corners = nodes.filter(({ x, y }) => Math.abs(x) > 0.7 && y > 0.6);
    expect(corners.length).toBeLessThan(nodes.length * 0.02);
  }, 30000);

  it("rend la même image pour la même photo", () => {
    expect(buildPortrait(PHOTOS[1][1]).places).toEqual(buildPortrait(PHOTOS[1][1]).places);
  }, 30000);
});

describe("contours", () => {
  it("suit le bord d'un disque", () => {
    const [columns, rows] = [41, 41];
    const values = Float32Array.from({ length: columns * rows }, (_, index) => 10 - Math.hypot((index % columns) - 20, Math.floor(index / columns) - 20));
    const lines = contours({ left: 0, top: 0, cell: 1, columns, rows, values }, 0);
    expect(lines).toHaveLength(1);
    for (const point of lines[0]) expect(Math.hypot(point[0] - 20, point[1] - 20)).toBeCloseTo(10, 0);
  });
});
