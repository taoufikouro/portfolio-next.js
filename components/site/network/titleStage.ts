import { buildAxons } from "./axons";
import type { Network } from "./draft";
import { NODE_COUNT } from "./draft";
import type { Title, TitleBlock, TitleSource } from "./lettering";
import type { NetworkRenderer, TitlePose } from "./renderer";
import { clamp01, mix, smooth } from "./timeline";
import { build } from "./workshop";

// Titre de l'accueil écrit par le réseau. La page garde son texte (référencement,
// lecteurs d'écran, repli) ; une fois les lettres prêtes, le canevas les
// dessine exactement par-dessus, à l'encre, puis l'encre se défait en
// neurones reliés au cerveau. Au défilement, ils y rentrent.

/** Marque du titre dans la page, et de son relais par le canevas (site.css). */
const TITLE = "[data-network-title]";
const TAKEN = "data-network-written";

const BIRTH_MS = 2600;
/** Le titre reste en encre le temps d'être lu, pendant que le cerveau se forme. */
const HOLD_MS = 900;
/** Changement de page : le titre rentre dans le cerveau. */
const EXIT_MS = 520;
/** Inclinaison des lettres vers le pointeur, en degrés. */
const TILT = 5;

type Layout = {
  /** Point de fuite, en pixels de page. */
  x: number;
  y: number;
  focus: number;
  blocks: { base: DOMMatrix; origin: DOMMatrix; back: DOMMatrix }[];
  /** Cadre du titre, en pixels de page. */
  frame: [left: number, top: number, right: number, bottom: number];
};

/** Mesure la mise en page réelle du titre : place, taille et perspective de chaque bloc. */
function read(heading: HTMLElement): { layout: Layout; blocks: TitleBlock[] } | null {
  const words = heading.querySelector<HTMLElement>(".hero-words");
  const elements = [...heading.querySelectorAll<HTMLElement>(".hero-block")];
  if (!words || elements.length === 0 || elements.length > 2) return null;
  const rect = words.getBoundingClientRect();
  const style = getComputedStyle(words);
  const [px, py] = style.perspectiveOrigin.split(" ").map(parseFloat);
  const flat = style.perspective === "none";
  const frame: Layout["frame"] = [Infinity, Infinity, -Infinity, -Infinity];
  const parts = elements.map((element) => {
    const css = getComputedStyle(element);
    const [ox, oy] = css.transformOrigin.split(" ").map(parseFloat);
    const size = parseFloat(css.fontSize);
    const [left, top] = [element.offsetLeft, element.offsetTop];
    const outer = element.getBoundingClientRect();
    frame[0] = Math.min(frame[0], outer.left + window.scrollX);
    frame[1] = Math.min(frame[1], outer.top + window.scrollY);
    frame[2] = Math.max(frame[2], outer.right + window.scrollX);
    frame[3] = Math.max(frame[3], outer.bottom + window.scrollY);
    const middle = left + element.offsetWidth / 2 - rect.width / 2;
    // Titre au-dessus du réseau, ou sur toute la largeur : le signal part de son milieu.
    const from: TitleSource = flat || Math.abs(middle) < rect.width * 0.1 ? "center" : middle < 0 ? "right" : "left";
    return {
      block: {
        lines: [...element.querySelectorAll<HTMLElement>(".hero-line")].map((line) => line.textContent ?? ""),
        align: css.textAlign === "right" ? "right" : css.textAlign === "center" ? "center" : "left",
        from,
        width: element.offsetWidth / size,
        size,
      } satisfies TitleBlock,
      place: {
        origin: new DOMMatrix().scale(1, -1, 1).translate(left + ox - px, top + oy - py),
        base: css.transform === "none" ? new DOMMatrix() : new DOMMatrix(css.transform),
        back: new DOMMatrix().translate(-ox, -oy).scale(size, size, size),
      },
    };
  });
  return {
    layout: { x: rect.left + window.scrollX + px, y: rect.top + window.scrollY + py, focus: flat ? 1e7 : parseFloat(style.perspective), blocks: parts.map(({ place }) => place), frame },
    blocks: parts.map(({ block }) => block),
  };
}

export type TitleFrame = {
  now: number;
  width: number;
  height: number;
  /** Le réseau de l'accueil est en place depuis cette heure (`null` : pas encore). */
  since: number | null;
  pointer: { x: number; y: number };
};

export function createTitleStage(renderer: NetworkRenderer, still: boolean, changed: () => void) {
  let heading: HTMLElement | null = null;
  let layout: Layout | null = null;
  let blocks: TitleBlock[] = [];
  /** Réglage pour lequel les lettres ont été bâties. */
  let key = "";
  let brain: Network | null = null;
  let title: Title | null = null;
  let loaded = false;
  let born = 0;
  let exit = 0;
  let stopBuilding: (() => void) | null = null;
  const pose: TitlePose = { blocks: new Float32Array(32), vanish: [0, 0], focus: 1, birth: 0, leave: 0 };

  function send() {
    if (!title || !brain) return;
    renderer.loadTitle(title, buildAxons(brain, title, blocks.map(({ from }) => from), NODE_COUNT));
    loaded = true;
    changed();
  }

  /** Relit la page ; un titre qui a disparu laisse ses lettres finir. */
  function measure(now: number) {
    const next = document.querySelector<HTMLElement>(TITLE);
    if (next !== heading) {
      if (!next && born && !still) exit = now;
      else {
        born = 0;
        exit = 0;
      }
      heading = next;
    }
    if (!heading) return;
    const found = read(heading);
    if (!found) return;
    layout = found.layout;
    // Les lettres suivent la taille du texte ; on ne les rebâtit que si leur grain doit changer.
    const wanted = JSON.stringify(found.blocks.map(({ size, width, ...rest }) => ({ ...rest, width: width.toFixed(1), size: Math.round(Math.log(size) / 0.16) })));
    if (wanted === key) return;
    key = wanted;
    blocks = found.blocks;
    stopBuilding?.();
    const take = (built: Title | null) => {
      title = built;
      if (built) send();
      else {
        // Caractère sans tracé : le texte de la page reste affiché.
        loaded = false;
        born = 0;
        heading?.removeAttribute(TAKEN);
      }
    };
    stopBuilding = build<Title | null>({ title: blocks }, () => import("./lettering").then(({ buildTitle }) => buildTitle(found.blocks)), take);
  }

  /** Le texte de la page a fini d'entrer. */
  const settled = () => heading !== null && heading.getAnimations({ subtree: true }).every(({ playState }) => playState === "finished");

  function frame({ now, width, height, since, pointer }: TitleFrame): TitlePose | null {
    if (!loaded || !layout) return null;
    if (exit) {
      const t = clamp01((now - exit) / EXIT_MS);
      if (t === 1) {
        exit = 0;
        born = 0;
        return null;
      }
      pose.leave = Math.max(pose.leave, smooth(t));
      return pose;
    }
    if (!heading) return null;
    if (!born) {
      if (!still && (since === null || now - since < HOLD_MS || !settled())) return null;
      born = now;
      heading.setAttribute(TAKEN, "");
    }
    const top = window.scrollY;
    layout.blocks.forEach(({ origin, base, back }, index) => {
      const tilt = still ? new DOMMatrix() : new DOMMatrix().rotate(-pointer.y * TILT * 0.6, pointer.x * TILT, 0);
      pose.blocks.set(origin.multiply(tilt).multiply(base).multiply(back).toFloat32Array(), index * 16);
    });
    pose.focus = layout.focus;
    pose.vanish = [layout.x - window.scrollX - width / 2, height / 2 - (layout.y - top)];
    pose.birth = still ? 1 : clamp01((now - born) / BIRTH_MS);
    const [, high, , low] = layout.frame;
    // Les lettres se défont pendant que le titre passe sous la barre.
    pose.leave = still ? 0 : clamp01((top - high * 0.3) / mix(high, low, 0.9));
    return low < top - 80 && pose.leave === 1 ? null : pose;
  }

  return {
    measure,
    frame,
    /** Le cerveau est prêt : ses fibres peuvent rejoindre les lettres. */
    connect(network: Network) {
      brain = network;
      send();
    },
    /** Le pointeur est sur le titre (0 à 1). */
    near(x: number, y: number): number {
      if (!heading || !layout || !born) return 0;
      const [left, up, right, down] = layout.frame;
      const [px, py] = [x + window.scrollX, y + window.scrollY];
      const gap = Math.max(left - px, px - right, up - py, py - down, 0);
      return clamp01(1 - gap / 90);
    },
    stop() {
      stopBuilding?.();
      heading?.removeAttribute(TAKEN);
    },
  };
}
