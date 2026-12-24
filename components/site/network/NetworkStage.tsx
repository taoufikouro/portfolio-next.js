"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { onFrame, STAGE_ORDER } from "../frame";
import { buildFormation, FORMATION_NAMES, LAYERS, type BuiltName, type FormationName, type Network } from "./formations";
import { createPortraitStage } from "./portraitStage";
import { createNetworkRenderer, rotation, type NetworkRenderer, type Pose, type Scene } from "./renderer";
import { PASS_SECONDS, relaunch } from "./signal";
import { clamp01, easeOut, mix, slotState, smooth } from "./timeline";
import { createTitleStage } from "./titleStage";

// Scène du réseau de neurones : un seul canevas fixe pour tout le site, monté
// dans le layout. Il survit aux changements de page, ce qui permet au réseau
// de se recâbler d'une page à l'autre au lieu de disparaître.
//
// - Au chargement, les neurones dispersés se rangent, puis les liaisons se
//   tissent de l'entrée vers la sortie.
// - Un signal traverse le réseau à intervalle régulier (`signal.ts`).
// - Sur l'accueil, il écrit aussi le titre (`titleStage.ts`).
// - Au défilement, le réseau passe d'un `NetworkSlot` au suivant et change
//   d'architecture ; la vitesse du défilement l'incline un peu.
// - Le pointeur incline la scène, active et écarte les neurones qu'il
//   approche ; un clic ou un appui lance un nouveau signal.
// - Rien n'est dessiné quand la scène est hors de l'écran, recouverte par une
//   section opaque (`data-network-cover`) ou quand l'onglet est masqué.
// - `prefers-reduced-motion: reduce` : image fixe, redessinée seulement au
//   défilement et au redimensionnement.

/** Allure de chaque formation : rotation continue (`spin` : axe vertical, `twist` : axe horizontal) ou balancement, inclinaisons, flottement des neurones. */
type Attitude = { spin: number; twist: number; sway: number; yaw: number; pitch: number; roll: number; wander: number };
const ATTITUDES: Record<FormationName, Attitude> = {
  scatter: { spin: 0, twist: 0, sway: 0.1, yaw: 0, pitch: 0, roll: 0, wander: 0.05 },
  brain: { spin: 0, twist: 0, sway: 0.42, yaw: 0.3, pitch: 0.12, roll: 0.02, wander: 0.004 },
  model: { spin: 0, twist: 1, sway: 0.14, yaw: 0.36, pitch: 0.14, roll: 0.03, wander: 0.004 },
  halo: { spin: 0, twist: 0, sway: 0.12, yaw: 0, pitch: 0, roll: 0, wander: 0.012 },
  portrait: { spin: 0, twist: 0, sway: 0.17, yaw: 0, pitch: 0.02, roll: 0, wander: 0.0016 },
  convolution: { spin: 0, twist: 0, sway: 0.22, yaw: 0.68, pitch: 0.2, roll: 0, wander: 0.002 },
  sequence: { spin: 1, twist: 0, sway: 0, yaw: 0, pitch: 0.34, roll: -0.22, wander: 0.004 },
  mesh: { spin: 1, twist: 0, sway: 0, yaw: 0, pitch: 0.2, roll: 0.2, wander: 0.004 },
  graph: { spin: 0.6, twist: 0, sway: 0.2, yaw: 0, pitch: 0.2, roll: 0.1, wander: 0.01 },
  attention: { spin: 0, twist: 0, sway: 0.24, yaw: -0.5, pitch: 0.14, roll: 0.02, wander: 0.003 },
  broken: { spin: 0, twist: 0, sway: 0.18, yaw: 0.2, pitch: 0.2, roll: 0, wander: 0.004 },
};
/** Largeur et hauteur occupées, quand elles diffèrent du cadre habituel (2,2 × 2,6). */
const SPANS: Partial<Record<FormationName, [number, number]>> = { brain: [2.14, 2.02], model: [2.4, 2.2], portrait: [2, 2.5] };
/** Force du signal et du pointeur, quand elle est réduite : le visage doit rester lisible à leur passage. */
const PULSES: Partial<Record<FormationName, number>> = { portrait: 0.4 };
const TOUCHES: Partial<Record<FormationName, number>> = { portrait: 0.16 };

type Slot = {
  element: HTMLElement;
  formation: FormationName;
  /** Centre du réseau, en pixels de page. */
  x: number;
  y: number;
  unit: number;
};

type Placement = { x: number; y: number; unit: number; attitude: Attitude };

const INTRO_MS = 2300;
const TRAVEL_MS = 1400;
/** Tissage des liaisons, une fois les neurones presque en place. */
const WEAVE_MS = 1500;
/** Image fixe : le signal est à mi-chemin. */
const STILL_CLOCK = PASS_SECONDS * 1.5;
const MAX_RATIO = 1.75;
const screenRatio = () => Math.min(window.devicePixelRatio || 1, MAX_RATIO);

/** Une photo est entourée d'une couronne, jusqu'à ce que le réseau sache la dessiner. */
function readSlots(draws: (element: HTMLElement) => boolean): Slot[] {
  return [...document.querySelectorAll<HTMLElement>("[data-network]")]
    .map((element): Slot | null => {
      const rect = element.getBoundingClientRect();
      const wanted = element.dataset.network as FormationName;
      const formation = wanted === "portrait" && !draws(element) ? "halo" : wanted;
      if (rect.width === 0 || rect.height === 0 || !LAYERS.includes(formation)) return null;
      const [wide, tall] = SPANS[formation] ?? [2.2, 2.6];
      return {
        element,
        formation,
        x: rect.left + window.scrollX + rect.width / 2,
        y: rect.top + window.scrollY + rect.height / 2,
        unit: Math.min(rect.width / wide, rect.height / tall),
      };
    })
    .filter((slot): slot is Slot => slot !== null)
    .sort((a, b) => a.y - b.y);
}

/** Lit `[data-network-cover]` : sections opaques qui recouvrent le canevas. */
function readCovers(): [number, number][] {
  return [...document.querySelectorAll<HTMLElement>("[data-network-cover]")].map((element) => {
    const rect = element.getBoundingClientRect();
    return [rect.top + window.scrollY, rect.bottom + window.scrollY];
  });
}

const mixAttitude = (a: Attitude, b: Attitude, t: number): Attitude => ({
  spin: mix(a.spin, b.spin, t),
  twist: mix(a.twist, b.twist, t),
  sway: mix(a.sway, b.sway, t),
  yaw: mix(a.yaw, b.yaw, t),
  pitch: mix(a.pitch, b.pitch, t),
  roll: mix(a.roll, b.roll, t),
  wander: mix(a.wander, b.wander, t),
});

/** Prépare les formations dans un worker (sur le fil principal s'il est refusé), `first` d'abord. */
function prepare(first: BuiltName[], ready: (name: FormationName, network: Network) => void): () => void {
  const names = [...new Set<BuiltName>(["scatter", ...first, ...FORMATION_NAMES])];
  const done = new Set<FormationName>();
  let stopped = false;
  const take = (name: FormationName, network: Network) => {
    if (stopped || done.has(name)) return;
    done.add(name);
    ready(name, network);
  };
  const here = () => {
    const name = names.find((candidate) => !done.has(candidate));
    if (stopped || !name) return;
    take(name, buildFormation(name));
    setTimeout(here, 30);
  };
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./builder.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ name: FormationName; network: Network }>) => {
      take(event.data.name, event.data.network);
      if (done.size === names.length) worker?.terminate();
    };
    worker.onerror = here;
    worker.postMessage(names);
  } catch {
    here();
  }
  return () => {
    stopped = true;
    worker?.terminate();
  };
}

function startStage(canvas: HTMLCanvasElement, renderer: NetworkRenderer, still: boolean, failed: () => void) {
  const loaded = new Set<FormationName>();
  const scene: Scene = {
    origin: [0, 0],
    unit: 1,
    rotation: new Float32Array(9),
    twist: 0,
    alpha: 1,
    time: 0,
    signal: 0,
    live: 0,
    wander: 0,
    pose: { from: "scatter", to: "scatter", mix: 0 },
    old: { from: "scatter", to: "scatter", mix: 0 },
    arrive: 1,
    pointer: [0, 0, 0],
    wires: [],
    exact: 0,
    moored: true,
    title: null,
  };

  let slots: Slot[] = [];
  let covers: [number, number][] = [];
  let width = 0;
  let height = 0;
  let ratio = screenRatio();

  let place = 0;
  let form = 0;
  /** Les neurones dispersés apparaissent d'abord ; ils se rangent dès que la formation est prête. */
  let woke = 0;
  let started = false;
  let travelFrom: Placement | null = null;
  let travelStart = 0;
  let travelLength = INTRO_MS;
  /** Pose de la page quittée : ses liaisons s'effacent pendant le trajet. */
  let old: Pose = scene.old;
  let placement: Placement = { x: 0, y: 0, unit: 1, attitude: ATTITUDES.scatter };

  let spin = 0.5;
  let clock = still ? STILL_CLOCK : 0;
  /** Décalage de l'horloge du signal : un clic le remet au départ. */
  let signalShift = 0;
  let blank = false;
  let slowFrames = 0;
  let lastTop = window.scrollY;
  let lean = 0;
  const pointer = { x: 0, y: 0, rawX: -9999, rawY: -9999, near: 0 };

  const title = createTitleStage(renderer, still, () => redraw());

  const portrait = createPortraitStage((network) => {
    renderer.load("portrait", network);
    loaded.add("portrait");
    measure();
    portrait.cover();
    redraw();
  });

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    renderer.resize(width, height, ratio);
  }

  /** Relit les emplacements ; si la page a changé, les neurones partent de leur place actuelle. */
  function measure() {
    title.measure(performance.now());
    portrait.watch();
    if (loaded.has("portrait")) portrait.cover();
    const next = readSlots(portrait.draws);
    covers = readCovers();
    // Un emplacement qui change de formation sous les yeux se recâble ; ailleurs, l'échange ne se voit pas.
    const changed = next.length !== slots.length || next.some((slot, index) => slot.element !== slots[index].element || (slot.formation !== slots[index].formation && Math.abs(form - index) < 1));
    slots = next;
    if (!changed || slots.length === 0) return;
    ({ place, form } = slotState(slots.map((slot) => slot.y), window.scrollY + window.innerHeight / 2, window.innerHeight));
    if (still || !started) return;
    old = { ...scene.pose };
    travelFrom = { ...placement };
    travelLength = TRAVEL_MS;
    travelStart = performance.now();
  }

  /** Première apparition : les neurones partent dispersés. */
  function begin(now: number) {
    started = true;
    const target = slots[Math.round(place)];
    travelFrom = still ? null : { x: target.x, y: target.y - window.scrollY, unit: target.unit, attitude: ATTITUDES.scatter };
    travelStart = now;
  }

  /** Formation à afficher : dispersée tant que la carte graphique ne l'a pas reçue. */
  const usable = (name: FormationName): FormationName => (loaded.has(name) ? name : "scatter");

  function render(now: number, delta: number) {
    const ready = renderer.ready();
    if (ready === null) return failed();
    if (!ready) {
      if (still) setTimeout(redraw, 50);
      return;
    }
    const top = window.scrollY;
    const viewport = window.innerHeight;
    if (!started && slots.length > 0 && loaded.has(slots[Math.round(form)].formation)) begin(now);
    if (!woke && loaded.has("scatter")) woke = now;

    const hidden = () => {
      if (!blank) renderer.clear();
      blank = true;
      lastTop = top;
    };
    if (!woke || (still && !started) || slots.length === 0 || covers.some(([start, end]) => start <= top && end >= top + viewport)) return hidden();

    const wanted = slotState(slots.map((slot) => slot.y), top + viewport / 2, viewport);
    const follow = 1 - Math.exp(-delta * 9);
    place = still ? Math.round(wanted.place) : wanted.far ? wanted.place : place + (wanted.place - place) * follow;
    form = still ? Math.round(wanted.place) : form + (wanted.form - form) * follow;
    const at = (value: number) => {
      const index = Math.min(slots.length - 1, Math.floor(value));
      return [slots[index], slots[Math.min(slots.length - 1, index + 1)], value - index] as const;
    };
    const [near, beyond, step] = at(place);
    const [from, to, t] = at(form);

    placement = {
      x: mix(near.x, beyond.x, step),
      y: mix(near.y, beyond.y, step) - top,
      unit: mix(near.unit, beyond.unit, step),
      attitude: mixAttitude(ATTITUDES[from.formation], ATTITUDES[to.formation], t),
    };
    const travel = !started ? 0 : travelFrom ? clamp01((now - travelStart) / travelLength) : 1;
    if (travelFrom && travel < 1) {
      const eased = easeOut(travel);
      placement = {
        x: mix(travelFrom.x, placement.x, eased),
        y: mix(travelFrom.y, placement.y, eased),
        unit: mix(travelFrom.unit, placement.unit, eased),
        attitude: mixAttitude(travelFrom.attitude, placement.attitude, eased),
      };
    } else travelFrom = null;

    const { attitude, unit } = placement;
    scene.pose = { from: usable(from.formation), to: usable(to.formation), mix: t };
    if (placement.y + unit * 1.9 < 0 || placement.y - unit * 1.9 > viewport) return hidden();
    blank = false;

    if (!still) {
      clock += delta;
      spin += delta * 0.16 * (0.25 + Math.max(attitude.spin, attitude.twist) * 0.75);
      // Le tour est remis à zéro seulement quand cela ne se voit pas.
      const whole = (value: number) => value > 0.999 || value < 0.001;
      if (spin > Math.PI && whole(attitude.spin) && whole(attitude.twist)) spin -= Math.PI * 2;
      const ease = 1 - Math.exp(-delta * 4);
      pointer.x += (clamp01(pointer.rawX / width) * 2 - 1 - pointer.x) * (pointer.rawX < -999 ? 0 : ease);
      pointer.y += (clamp01(pointer.rawY / viewport) * 2 - 1 - pointer.y) * (pointer.rawY < -999 ? 0 : ease);
      const gap = Math.hypot(pointer.rawX - placement.x, pointer.rawY - placement.y) / unit;
      const close = travelFrom || (t > 0.05 && t < 0.95) ? 0 : Math.max(clamp01((1.5 - gap) / 0.5) * mix(TOUCHES[from.formation] ?? 1, TOUCHES[to.formation] ?? 1, t), title.near(pointer.rawX, pointer.rawY));
      pointer.near += (close - pointer.near) * ease;
      const speed = Math.max(-1, Math.min(1, (top - lastTop) / Math.max(delta, 0.004) / 2600));
      lean += (speed - lean) * (1 - Math.exp(-delta * 5));
    }
    lastTop = top;

    const sway = still ? 0 : Math.sin(clock * 0.32) * attitude.sway;
    rotation(attitude.pitch + pointer.y * 0.16 + lean * 0.3, spin * attitude.spin + attitude.yaw + sway + pointer.x * 0.3, attitude.roll, scene.rotation);

    // Liaisons tracées : tout de suite si rien ne bouge, sinon à l'arrivée.
    const woven = still ? 1 : !started ? 0 : clamp01((now - travelStart - travelLength * 0.5) / WEAVE_MS);
    const { pose } = scene;
    // Celles du visage sont très courtes : tendues entre des neurones encore loin, elles feraient une pelote.
    const knit = pose.to === "portrait" ? 0.82 : 0.45;
    scene.wires =
      pose.from === pose.to
        ? [{ name: pose.from, drawn: woven, shown: 1 }]
        : [
            { name: pose.from, drawn: woven, shown: 1 - smooth(t / (pose.from === "portrait" ? 0.12 : 0.45)) },
            { name: pose.to, drawn: clamp01((t - knit) / (0.97 - knit)) * woven, shown: 1 },
          ];
    if (travel < 0.2) scene.wires.push({ name: old.mix < 0.5 ? old.from : old.to, drawn: 1, shown: 1 - smooth(travel / 0.14) });

    const float = still ? 0 : Math.sin(clock * 0.7) * unit * 0.02;
    scene.origin = [placement.x - width / 2, height / 2 - placement.y + float];
    scene.unit = unit;
    scene.twist = spin * attitude.twist;
    scene.time = clock;
    scene.signal = clock - signalShift;
    // Figé sur le visage, le signal ne serait qu'une tache d'ombre.
    scene.live = (still ? (from.formation === "portrait" ? 0 : 1) : smooth(woven * 1.4 - 0.4)) * mix(PULSES[from.formation] ?? 1, PULSES[to.formation] ?? 1, t);
    scene.exact = mix(pose.from === "portrait" ? 1 : 0, pose.to === "portrait" ? 1 : 0, t);
    scene.moored = !still || pose.from === "brain";
    scene.wander = still ? 0 : attitude.wander;
    scene.old = old;
    scene.arrive = still ? 1 : travel;
    scene.alpha = still ? 1 : clamp01((now - woke) / 600);
    scene.pointer = [(pointer.rawX - placement.x) / unit, -(pointer.rawY - placement.y) / unit, pointer.near];
    scene.title = title.frame({ now, width, height, since: started && !travelFrom && from.formation === "brain" ? travelStart : null, pointer });
    renderer.draw(scene);

    // Machine modeste : la définition baisse par paliers plutôt que la fluidité.
    if (still) return;
    slowFrames = delta > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
    if (slowFrames > 20 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio - 0.3);
      slowFrames = 0;
      resize();
    }
  }

  const redraw = () => {
    if (still) render(performance.now(), 0);
  };
  const refresh = () => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
    measure();
    redraw();
  };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    pointer.rawX = event.clientX;
    pointer.rawY = event.clientY;
  };
  const onPress = () => {
    signalShift = relaunch(clock, signalShift);
  };

  resize();
  measure();
  const visible = slots.slice(Math.round(form)).map((slot) => slot.formation).filter((name) => name !== "portrait");
  const stopPreparing = prepare(visible, (name, network) => {
    renderer.load(name, network);
    if (name === "brain") title.connect(network);
    loaded.add(name);
    redraw();
  });
  const observer = new ResizeObserver(refresh);
  observer.observe(document.body);
  observer.observe(canvas);
  let stopFrame: (() => void) | null = null;
  if (still) window.addEventListener("scroll", redraw, { passive: true });
  else {
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPress, { passive: true });
    stopFrame = onFrame(render, STAGE_ORDER);
  }

  return {
    refresh,
    stop() {
      stopFrame?.();
      stopPreparing();
      title.stop();
      portrait.stop();
      observer.disconnect();
      window.removeEventListener("scroll", redraw);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPress);
      renderer.dispose();
    },
  };
}

export function NetworkStage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof startStage> | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const root = element.closest<HTMLElement>(".site-root");
    const fallback = () => root?.setAttribute("data-network-fallback", "");
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");

    /** Contexte perdu, ou nuanceurs refusés par le pilote : l'image fixe prend le relais. */
    const lost = () => {
      stage.current?.stop();
      stage.current = null;
      fallback();
    };
    const start = () => {
      stage.current?.stop();
      stage.current = null;
      // À sa taille définitive avant d'ouvrir le contexte : les tampons ne sont créés qu'une fois.
      const ratio = screenRatio();
      element.width = Math.max(1, Math.round(element.clientWidth * ratio));
      element.height = Math.max(1, Math.round(element.clientHeight * ratio));
      const renderer = createNetworkRenderer(element);
      if (!renderer) return fallback();
      stage.current = startStage(element, renderer, query.matches, lost);
    };
    start();
    query.addEventListener("change", start);
    element.addEventListener("webglcontextlost", lost);
    return () => {
      query.removeEventListener("change", start);
      element.removeEventListener("webglcontextlost", lost);
      stage.current?.stop();
      stage.current = null;
    };
  }, []);

  // Nouvelle page : les emplacements ont changé, le réseau s'y rend.
  useEffect(() => stage.current?.refresh(), [pathname]);

  return <canvas ref={canvas} aria-hidden="true" className="network-canvas" />;
}
