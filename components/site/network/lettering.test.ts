import { describe, expect, it } from "vitest";

import { buildAxons } from "./axons";
import { buildFormation, NODE_COUNT } from "./formations";
import { buildTitle, outline, writable, type Title, type TitleBlock } from "./lettering";
import { LETTER_DEPTH, LETTER_SPAN, PASS_SECONDS, SPEED } from "./signal";

const block = (lines: string[], from: TitleBlock["from"], size: number, width = 5): TitleBlock => ({ lines, align: from === "left" ? "right" : "left", from, width, size });

const titles: [string, TitleBlock[]][] = [
  ["Data Scientist", [block(["Data"], "right", 230, 2.6), block(["Scientist"], "left", 100, 5)]],
  ["Ingénieur en intelligence artificielle", [block(["Ingénieur"], "right", 110), block(["en intelligence", "artificielle"], "left", 70, 8)]],
  ["Développeur", [block(["Développeur"], "center", 180, 7)]],
];

function built(blocks: TitleBlock[]): Title {
  const title = buildTitle(blocks);
  if (!title) throw new Error("titre refusé");
  return title;
}

describe("titre écrit en neurones", () => {
  it("capitales, comme la page ; un caractère sans tracé garde le texte", () => {
    expect(writable("Développeur d'IA & Data")).toBe("DÉVELOPPEUR D’IA & DATA");
    expect(writable("データ")).toBeNull();
    expect(buildTitle([block(["Data ★"], "center", 200)])).toBeNull();
  });

  it("les contours sont fermés et gardent leurs angles", () => {
    expect(outline("D")).toHaveLength(2);
    expect(outline("T")[0].corners.size).toBe(8);
    expect(outline("O").every(({ corners }) => corners.size === 0)).toBe(true);
  });

  it.each(titles)("%s : neurones et liaisons valides, dans le sens du signal", (_, blocks) => {
    const { count, places, traits, edges, bends, straight, fields, doors } = built(blocks);
    expect(count).toBeGreaterThan(800);
    expect(count).toBeLessThan(NODE_COUNT);
    expect(places.every(Number.isFinite)).toBe(true);
    for (let index = 0; index < count; index += 1) {
      const depth = traits[index * 4];
      if (depth < LETTER_DEPTH - 1e-6 || depth > LETTER_DEPTH + LETTER_SPAN + 1e-6) expect.fail(`neurone ${index} : rang ${depth}`);
    }
    expect(bends).toHaveLength(edges.length * 2);
    expect(straight).toBeLessThan(edges.length / 2);
    for (let index = 0; index < edges.length / 2; index += 1) {
      const [from, to] = [edges[index * 2] - NODE_COUNT, edges[index * 2 + 1] - NODE_COUNT];
      if (from < 0 || to < 0 || from >= count || to >= count || traits[from * 4] > traits[to * 4]) expect.fail(`liaison ${index} : ${from} vers ${to}`);
    }
    expect(fields).toHaveLength(blocks.length);
    expect(fields.every(({ data, columns, rows }) => data.length === columns * rows && data.includes(255))).toBe(true);
    expect(doors.every((entries) => entries.length > 0)).toBe(true);
  });

  it("le cerveau est relié aux lettres, de son côté visible", () => {
    const [, blocks] = titles[0];
    const title = built(blocks);
    const brain = buildFormation("brain");
    const { edges, bends } = buildAxons(brain, title, blocks.map(({ from }) => from), NODE_COUNT);
    expect(edges.length / 2).toBe(title.doors.flat().length);
    expect(bends).toHaveLength(edges.length * 2);
    for (let index = 0; index < edges.length; index += 2) {
      const left = title.traits[(edges[index + 1] - NODE_COUNT) * 4 + 3] === 0;
      expect(brain.places[edges[index] * 4] < 0).toBe(left);
      expect(brain.places[edges[index] * 4 + 2]).toBeGreaterThan(0);
    }
  });

  it("le signal atteint la dernière lettre avant de s'effacer", () => {
    // Deux passages sont suivis à la fois : le plus ancien va jusqu'à deux fois la durée.
    expect(LETTER_DEPTH + LETTER_SPAN).toBeLessThan(2 * SPEED);
    expect(PASS_SECONDS).toBeGreaterThan(0);
  });
});
