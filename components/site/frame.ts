// Horloge commune du site : une seule boucle d'animation. Le défilement passe
// d'abord, le réseau ensuite : les deux bougent dans la même image, sans
// décalage entre les textes et le canevas.

type Step = (now: number, delta: number) => void;

/** Rangs dans une image. */
export const SCROLL_ORDER = 0;
export const STAGE_ORDER = 1;

const steps: { order: number; step: Step }[] = [];
let frame = 0;
let last = 0;

function tick(now: number) {
  frame = steps.length > 0 ? requestAnimationFrame(tick) : 0;
  const delta = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  for (const { step } of [...steps]) step(now, delta);
}

/** Appelle `step` à chaque image ; la boucle s'arrête quand plus rien n'est inscrit. */
export function onFrame(step: Step, order: number): () => void {
  const entry = { order, step };
  steps.push(entry);
  steps.sort((a, b) => a.order - b.order);
  if (!frame) {
    last = 0;
    frame = requestAnimationFrame(tick);
  }
  return () => {
    const index = steps.indexOf(entry);
    if (index >= 0) steps.splice(index, 1);
  };
}
