import { describe, expect, it } from "vitest";

import { buildFormation, FORMATION_NAMES, MAX_EDGES, NODE_COUNT } from "./formations";
import { PASS_SECONDS, relaunch, SPEED } from "./signal";
import { slotState } from "./timeline";

const formations = FORMATION_NAMES.map((name) => [name, buildFormation(name)] as const);

describe("formations du réseau", () => {
  it("la même à chaque visite", () => {
    expect(buildFormation("brain")).toEqual(formations.find(([name]) => name === "brain")?.[1]);
  });

  it.each(formations)("%s : tous les neurones, sans valeur invalide", (_, { places, traits }) => {
    expect(places).toHaveLength(NODE_COUNT * 4);
    expect(places.every(Number.isFinite)).toBe(true);
    expect(traits.every((value) => value >= 0 && value <= 1)).toBe(true);
    const visible = Array.from({ length: NODE_COUNT }, (_, index) => traits[index * 4 + 2] > 0).filter(Boolean).length;
    expect(visible).toBeGreaterThan(3000);
  });

  it.each(formations)("%s : liaisons dans les limites, jamais à rebours du signal", (_, { traits, edges, bends, straight }) => {
    const count = edges.length / 2;
    expect(count).toBeLessThanOrEqual(MAX_EDGES);
    expect(bends).toHaveLength(count * 4);
    expect(straight).toBeLessThanOrEqual(count);
    for (let index = 0; index < count; index += 1) {
      const [from, to] = [edges[index * 2], edges[index * 2 + 1]];
      if (from === to || to >= NODE_COUNT || traits[from * 4] > traits[to * 4]) expect.fail(`liaison ${index} : ${from} vers ${to}`);
      const bent = bends[index * 4] !== 0 || bends[index * 4 + 1] !== 0 || bends[index * 4 + 2] !== 0;
      if (bent !== index >= straight) expect.fail(`liaison ${index} mal rangée`);
    }
  });
});

describe("signal", () => {
  it("atteint la sortie avant le passage suivant", () => {
    expect(SPEED).toBeGreaterThan(1);
  });

  it("un clic remet le signal à l'entrée, sans jamais le faire reculer", () => {
    const clock = PASS_SECONDS * 5.4;
    const shift = relaunch(clock, 0);
    const signal = clock - shift;
    expect(signal).toBeCloseTo(PASS_SECONDS * 6);
    expect(clock + 1 - relaunch(clock + 1, shift)).toBeGreaterThan(signal);
  });
});

describe("parcours entre les emplacements", () => {
  it("sans emplacement, avant le premier et après le dernier : immobile", () => {
    expect(slotState([], 500, 900)).toEqual({ place: 0, form: 0, far: false });
    expect(slotState([400, 1200], 100, 900).place).toBe(0);
    expect(slotState([400, 1200], 5000, 900)).toEqual({ place: 1, form: 1, far: false });
  });

  it("voisins : passage continu et croissant", () => {
    let previous = 0;
    for (let middle = 400; middle <= 1200; middle += 20) {
      const { place, far } = slotState([400, 1200], middle, 900);
      expect(far).toBe(false);
      expect(place).toBeGreaterThanOrEqual(previous);
      previous = place;
    }
    expect(previous).toBe(1);
  });

  it("éloignés : jamais à mi-chemin, le réseau ne traverse pas les textes", () => {
    for (let middle = 401; middle < 6000; middle += 50) {
      const { place, far } = slotState([400, 6000], middle, 900);
      expect(far).toBe(true);
      expect(Number.isInteger(place)).toBe(true);
    }
  });
});
