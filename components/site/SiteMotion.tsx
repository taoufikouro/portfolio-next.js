"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Mouvements déclenchés par le visiteur. Amélioration progressive :
 * - sans JavaScript ou sous `prefers-reduced-motion: reduce`, rien n'est
 *   masqué ni animé ;
 * - sinon, chaque élément `[data-reveal]` encore sous la ligne de flottaison
 *   passe à « pending » (masqué par le CSS), puis à « shown » quand il entre
 *   dans la fenêtre. Ce qui est déjà visible au chargement n'est pas touché ;
 * - `[data-glint]` : un reflet suit le pointeur sur la surface (souris).
 */
export function SiteMotion() {
  const pathname = usePathname();

  // Le défilement doux ne sert qu'aux ancres : Next.js le suspend pendant un
  // changement de page quand `<html>` porte cet attribut (posé ici, l'admin
  // partageant la même racine).
  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.scrollBehavior = "smooth";
    return () => {
      delete dataset.scrollBehavior;
    };
  }, []);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const elements = [...document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-reveal='shown'])")];
    const show = (element: Element) => element.setAttribute("data-reveal", "shown");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          show(entry.target);
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );

    for (const element of elements) {
      if (element.getBoundingClientRect().top < window.innerHeight * 0.88) continue;
      element.setAttribute("data-reveal", "pending");
      observer.observe(element);
    }

    // Impression, ou focus clavier sur un élément encore masqué : tout s'affiche.
    const showAll = () => elements.forEach(show);
    const onFocus = (event: FocusEvent) => {
      const pending = (event.target as Element | null)?.closest?.("[data-reveal='pending']");
      if (pending) show(pending);
    };
    window.addEventListener("beforeprint", showAll);
    document.addEventListener("focusin", onFocus);
    return () => {
      observer.disconnect();
      window.removeEventListener("beforeprint", showAll);
      document.removeEventListener("focusin", onFocus);
    };
  }, [pathname]);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const surface = (event.target as Element | null)?.closest?.<HTMLElement>("[data-glint]");
      if (!surface) return;
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty("--glint-x", `${event.clientX - rect.left}px`);
      surface.style.setProperty("--glint-y", `${event.clientY - rect.top}px`);
    };
    document.addEventListener("pointermove", onPointer, { passive: true });
    return () => document.removeEventListener("pointermove", onPointer);
  }, []);

  return null;
}
