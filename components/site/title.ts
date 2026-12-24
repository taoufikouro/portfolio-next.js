// Grand titre de l'accueil : le titre professionnel est partagé en deux blocs,
// de part et d'autre du réseau, chacun dimensionné pour remplir sa moitié.
// Module pur, testé.

/** Largeur des capitales de Geologica (graisse 800, approche −0,04 em), en em : mesurée dans Chrome. */
const WIDTHS: Record<string, number> = {
  A: 0.705, B: 0.626, C: 0.607, D: 0.692, E: 0.603, F: 0.56, G: 0.713, H: 0.742, I: 0.303, J: 0.498, K: 0.706, L: 0.526, M: 0.903,
  N: 0.747, O: 0.792, P: 0.625, Q: 0.792, R: 0.654, S: 0.603, T: 0.56, U: 0.723, V: 0.699, W: 1.036, X: 0.661, Y: 0.635, Z: 0.55,
  "0": 0.646, "1": 0.408, "2": 0.559, "3": 0.547, "4": 0.565, "5": 0.552, "6": 0.61, "7": 0.535, "8": 0.575, "9": 0.598,
  "&": 0.733, "-": 0.358, "'": 0.212, "’": 0.212, " ": 0.166,
};
const DEFAULT_WIDTH = 0.75;

/** Largeur approchée d'un texte en capitales, en em (accents ignorés). */
export function capsWidth(text: string): number {
  const letters = text.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return [...letters].reduce((sum, letter) => sum + (WIDTHS[letter] ?? DEFAULT_WIDTH), 0);
}

/** Mots du titre, un par ligne ; un mot court (« en », « & », « de ») reste avec le suivant. */
export function titleLines(text: string): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let pending = "";
  words.forEach((word, index) => {
    const short = word.length <= 2 && index < words.length - 1;
    if (short) pending = pending ? `${pending} ${word}` : word;
    else {
      lines.push(pending ? `${pending} ${word}` : word);
      pending = "";
    }
  });
  return lines;
}

export type HeroTitle = { left: string[]; right: string[] };

/**
 * Partage les lignes en deux blocs de longueur voisine. Un titre d'un seul mot
 * reste entier : tout est dans `left`, `right` est vide.
 */
export function splitHeroTitle(text: string): HeroTitle {
  const lines = titleLines(text);
  if (lines.length < 2) return { left: lines, right: [] };
  const size = (part: string[]) => part.join("").length;
  let best = 1;
  for (let cut = 1; cut < lines.length; cut += 1) {
    const gap = Math.abs(size(lines.slice(0, cut)) - size(lines.slice(cut)));
    if (gap < Math.abs(size(lines.slice(0, best)) - size(lines.slice(best)))) best = cut;
  }
  return { left: lines.slice(0, best), right: lines.slice(best) };
}

/** Largeur du bloc, en em : celle de sa ligne la plus longue. */
export function blockWidth(lines: readonly string[]): number {
  return Math.max(0.5, ...lines.map(capsWidth));
}
