import { describe, expect, it } from "vitest";

import { gradeLine, paragraphs, periodLine, plural, profileLinks } from "./format";

describe("petits textes du site", () => {
  it("pluriel", () => {
    expect(plural(0, "projet")).toBe("0 projet");
    expect(plural(1, "projet")).toBe("1 projet");
    expect(plural(5, "projet")).toBe("5 projets");
  });

  it("paragraphes séparés par une ligne vide", () => {
    expect(paragraphs("Un\nsuite\n\n  Deux \n \n\n")).toEqual(["Un\nsuite", "Deux"]);
    expect(paragraphs("  ")).toEqual([]);
  });

  it("mention et moyenne, seules ou ensemble", () => {
    expect(gradeLine({ honors: "Très Bien", grade: "16.28" })).toBe("Mention Très Bien, moyenne 16,28/20");
    expect(gradeLine({ honors: null, grade: "16.28" })).toBe("Moyenne 16,28/20");
    expect(gradeLine({ honors: null, grade: null })).toBeNull();
  });

  it("période, terminée ou en cours", () => {
    const startDate = new Date(Date.UTC(2022, 10, 1));
    expect(periodLine({ startDate, endDate: new Date(Date.UTC(2025, 7, 1)) })).toBe("Novembre 2022 à août 2025");
    expect(periodLine({ startDate, endDate: null })).toBe("Novembre 2022 à aujourd'hui");
  });

  it("liens du profil : seulement ceux qui existent", () => {
    const links = profileLinks({ githubUrl: "https://github.com/exemple", linkedinUrl: null, resumeHref: null });
    expect(links).toEqual([{ href: "https://github.com/exemple", label: "GitHub" }]);
  });
});
