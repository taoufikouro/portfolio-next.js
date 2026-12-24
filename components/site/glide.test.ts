import { describe, expect, it } from "vitest";

import { approach, glideEase, glideLength, isFine, wheelDistance, WHEEL_RATE } from "./glide";

describe("défilement", () => {
  it("se rapproche sans jamais dépasser, puis s'arrête exactement sur la cible", () => {
    let position = 0;
    for (let frame = 0; frame < 200; frame += 1) {
      const next = approach(position, 600, WHEEL_RATE, 1 / 60);
      expect(next).toBeGreaterThanOrEqual(position);
      expect(next).toBeLessThanOrEqual(600);
      position = next;
    }
    expect(position).toBe(600);
  });

  it("même trajet à 60 et à 120 images par seconde", () => {
    const at = (rate: number) => Array.from({ length: rate / 4 }).reduce<number>((position) => approach(position, 1000, WHEEL_RATE, 1 / rate), 0);
    expect(at(60)).toBeCloseTo(at(120), 5);
  });

  it("molette, lignes et pages donnent des pixels ; un petit pas est un pavé tactile", () => {
    expect(wheelDistance(100, 0, 900)).toBe(100);
    expect(wheelDistance(3, 1, 900)).toBe(120);
    expect(wheelDistance(1, 2, 900)).toBe(810);
    expect([isFine(4, 0), isFine(-100, 0), isFine(3, 1)]).toEqual([true, false, false]);
  });

  it("ancres : départ et arrivée exacts, durée bornée", () => {
    expect([glideEase(0), glideEase(0.5), glideEase(1)]).toEqual([0, 0.5, 1]);
    expect(glideLength(100)).toBeGreaterThan(600);
    expect(glideLength(50_000)).toBe(1500);
  });
});
