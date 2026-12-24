"use client";

import { useEffect } from "react";

import { onFrame, SCROLL_ORDER } from "./frame";
import { approach, FINE_RATE, glideEase, glideLength, isFine, WHEEL_RATE, wheelDistance } from "./glide";

/** Vrai si l'événement concerne une zone qui défile elle-même (menu, code, tableau). */
function scrollsInside(target: EventTarget | null, delta: number): boolean {
  for (let node = target instanceof Element ? target : null; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    if (node instanceof HTMLDialogElement) return true;
    if (node.scrollHeight <= node.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(node).overflowY)) continue;
    if (delta < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
  }
  return false;
}

/**
 * Défilement de la page à la molette et par les ancres, lissé et calculé dans
 * la même image que le réseau de neurones. Le reste garde le comportement du
 * navigateur : doigt, clavier, barre de défilement, zoom, zones qui défilent
 * elles-mêmes. Rien n'est lissé sous `prefers-reduced-motion: reduce`.
 */
export function SmoothScroll() {
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let position = 0;
    let target = 0;
    let rate = WHEEL_RATE;
    let glide: { from: number; start: number; length: number } | null = null;
    let stopFrame: (() => void) | null = null;

    const limit = () => document.documentElement.scrollHeight - window.innerHeight;
    const stop = () => {
      stopFrame?.();
      stopFrame = null;
      glide = null;
    };
    const step = (now: number, delta: number) => {
      // Un autre geste (barre de défilement, changement de page) a pris la main.
      if (Math.abs(window.scrollY - position) > 2) return stop();
      if (glide) {
        if (!glide.start) glide.start = now;
        const t = Math.min(1, (now - glide.start) / glide.length);
        position = glide.from + (target - glide.from) * glideEase(t);
      } else position = approach(position, target, rate, delta);
      window.scrollTo({ top: position, behavior: "instant" });
      if (position === target) stop();
    };
    const run = () => {
      stopFrame ??= onFrame(step, SCROLL_ORDER);
    };

    const onWheel = (event: WheelEvent) => {
      if (query.matches || event.defaultPrevented || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (scrollsInside(event.target, event.deltaY)) return;
      event.preventDefault();
      if (!stopFrame || glide) {
        glide = null;
        position = target = window.scrollY;
      }
      rate = isFine(event.deltaY, event.deltaMode) ? FINE_RATE : WHEEL_RATE;
      target = Math.min(limit(), Math.max(0, target + wheelDistance(event.deltaY, event.deltaMode, window.innerHeight)));
      if (target !== position) run();
    };

    // Avant le lien de Next.js, qui laisse passer un clic déjà traité.
    const onClick = (event: MouseEvent) => {
      if (query.matches || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.origin !== location.origin || link.pathname !== location.pathname || !link.hash) return;
      const section = document.getElementById(decodeURIComponent(link.hash.slice(1)));
      if (!section) return;
      event.preventDefault();
      if (link.hash !== location.hash) history.pushState(null, "", link.hash);
      // À l'image suivante : le menu mobile a eu le temps de se fermer.
      requestAnimationFrame(() => {
        stop();
        if (!section.hasAttribute("tabindex")) section.tabIndex = -1;
        section.focus({ preventScroll: true });
        position = window.scrollY;
        const top = section.getBoundingClientRect().top + position - parseFloat(getComputedStyle(section).scrollMarginTop || "0");
        target = Math.round(Math.min(limit(), Math.max(0, top)));
        if (target === position) return;
        glide = { from: position, start: 0, length: glideLength(target - position) };
        run();
      });
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("click", onClick, { capture: true });
    window.addEventListener("keydown", stop);
    window.addEventListener("pointerdown", stop);
    return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("keydown", stop);
      window.removeEventListener("pointerdown", stop);
    };
  }, []);

  return null;
}
