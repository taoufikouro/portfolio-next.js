import type { Network } from "./draft";
import { PHOTO_HEIGHT, PHOTO_WIDTH, type Photo } from "./photo";
import { build } from "./workshop";

// Portrait : lit la photo du profil dans la page et la confie au worker.
// Le site la sert lui-même (optimiseur d'images) : ses pixels sont lisibles, et
// rien n'est envoyé ailleurs.

/** Marque du cadre dont la photo est redessinée par le réseau (site.css). */
const TAKEN = "data-network-written";

/** Pixels de la photo, cadrée comme dans la page (4 × 5, centrée). */
async function readPhoto(source: string): Promise<Photo> {
  const image = new Image();
  image.decoding = "async";
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_WIDTH;
  canvas.height = PHOTO_HEIGHT;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canevas 2D indisponible");
  const scale = Math.max(PHOTO_WIDTH / image.naturalWidth, PHOTO_HEIGHT / image.naturalHeight);
  const [wide, tall] = [image.naturalWidth * scale, image.naturalHeight * scale];
  context.drawImage(image, (PHOTO_WIDTH - wide) / 2, (PHOTO_HEIGHT - tall) / 2, wide, tall);
  return { width: PHOTO_WIDTH, height: PHOTO_HEIGHT, pixels: context.getImageData(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT).data };
}

export function createPortraitStage(ready: (network: Network) => void) {
  let source = "";
  let done = false;
  let stopBuilding: (() => void) | null = null;
  let stopped = false;

  return {
    /** Prépare la photo de la page, une seule fois ; en cas d'échec, elle reste affichée telle quelle. */
    watch() {
      const wanted = document.querySelector<HTMLElement>("[data-network-photo]")?.dataset.networkPhoto;
      if (!wanted || wanted === source) return;
      source = wanted;
      done = false;
      stopBuilding?.();
      readPhoto(wanted)
        .then((photo) => {
          if (stopped || wanted !== source) return;
          stopBuilding = build<Network>({ photo }, () => import("./portrait").then(({ buildPortrait }) => buildPortrait(photo)), (network) => {
            done = true;
            ready(network);
          });
        })
        .catch(() => undefined);
    },
    /** Le réseau dessine la photo de cet emplacement. */
    draws: (element: HTMLElement) => done && element.dataset.networkPhoto === source,
    /** Masque les photos redessinées. */
    cover() {
      for (const element of document.querySelectorAll<HTMLElement>("[data-network-photo]")) {
        if (done && element.dataset.networkPhoto === source) element.setAttribute(TAKEN, "");
      }
    },
    stop() {
      stopped = true;
      stopBuilding?.();
      document.querySelectorAll(`[data-network-photo][${TAKEN}]`).forEach((element) => element.removeAttribute(TAKEN));
    },
  };
}
