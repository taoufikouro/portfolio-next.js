import { createRandom } from "./random";

// Image de remplacement d'un contenu sans image : un réseau de neurones vu de
// près. Le dessin dépend du slug : chaque contenu a le sien, et il reste le
// même à chaque visite. SVG rendu côté serveur, sans fichier.

const WIDTH = 160;
const HEIGHT = 100;

/** Empreinte FNV-1a d'un texte (graine du tirage). */
export function seedOf(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  return hash >>> 0;
}

export type Art = {
  /** Fond noir (sinon argenté). */
  dark: boolean;
  links: { x1: number; y1: number; x2: number; y2: number; lit: boolean }[];
  neurons: { x: number; y: number; r: number; lit: boolean }[];
};

const round = (value: number) => Math.round(value * 10) / 10;

/** Des couches de gauche à droite, et un chemin activé qui traverse le réseau. */
export function artOf(key: string): Art {
  const random = createRandom(seedOf(key));
  const dark = random() < 0.5;
  const columns = 4 + Math.floor(random() * 2);
  const tilt = (random() - 0.5) * 34;
  const layers = Array.from({ length: columns }, (_, column) => {
    const size = 3 + Math.floor(random() * 4);
    const x = 8 + (column / (columns - 1)) * (WIDTH - 16);
    const spacing = 92 / size;
    return Array.from({ length: size }, (_, row) => ({
      x: round(x + (random() - 0.5) * 9),
      y: round(HEIGHT / 2 + (row - (size - 1) / 2) * spacing + (column / (columns - 1) - 0.5) * tilt + (random() - 0.5) * 5),
      r: round(2.6 + random() ** 2 * 5),
      lit: false,
    }));
  });
  // Deux neurones actifs par couche : les liaisons entre eux portent le signal.
  for (const layer of layers) for (let count = 0; count < 2; count += 1) layer[Math.floor(random() * layer.length)].lit = true;
  const links = layers.slice(1).flatMap((layer, index) =>
    layers[index].flatMap((from) => layer.map((to) => ({ x1: from.x, y1: from.y, x2: to.x, y2: to.y, lit: from.lit && to.lit }))),
  );
  return { dark, links: links.sort((a, b) => Number(a.lit) - Number(b.lit)), neurons: layers.flat() };
}

export function NetworkArt({ seed, className }: { seed: string; className?: string }) {
  const { dark, links, neurons } = artOf(seed);
  const [line, active, rest] = dark ? ["#4a5058", "#ffffff", "#1b1e22"] : ["#a7adb5", "#0a0b0d", "#ffffff"];
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid slice" className={className}>
      <rect x="-200" y="-200" width="600" height="600" fill={dark ? "#0a0b0d" : "#dfe3e7"} />
      {links.map(({ lit, ...link }, index) => (
        <line key={index} {...link} stroke={lit ? active : line} strokeWidth={lit ? 0.9 : 0.35} />
      ))}
      {neurons.map((neuron, index) => (
        <circle key={index} cx={neuron.x} cy={neuron.y} r={neuron.r} fill={neuron.lit ? active : rest} stroke={neuron.lit ? active : line} strokeWidth="0.6" />
      ))}
    </svg>
  );
}
