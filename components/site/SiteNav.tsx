"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { SITE_LINKS, sectionOfPath, type SectionId } from "./links";

/**
 * Section de l'accueil au milieu de l'écran (suivi du défilement). Sans
 * JavaScript, aucun lien n'est marqué ; les ancres fonctionnent quand même.
 */
function useSectionInView(enabled: boolean): SectionId | null {
  const [active, setActive] = useState<SectionId | null>(null);
  useEffect(() => {
    if (!enabled || !("IntersectionObserver" in window)) return;
    const sections = SITE_LINKS.map((link) => document.getElementById(link.id)).filter((element): element is HTMLElement => element !== null);
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const current = SITE_LINKS.find((link) => visible.has(link.id));
        setActive(current ? current.id : null);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [enabled]);
  return enabled ? active : null;
}

/**
 * Navigation par ancres vers les sections de l'accueil (E67). Écrans larges :
 * liens en ligne, le contact en bouton. En dessous : menu plein écran dans un
 * `<dialog>` modal natif (focus retenu, Échap pour fermer).
 */
export function SiteNav() {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const inView = useSectionInView(onHome);
  const current = onHome ? inView : sectionOfPath(pathname);
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();

  const items = SITE_LINKS.map((link) => ({
    ...link,
    current: link.id === current ? (onHome ? ("location" as const) : ("true" as const)) : undefined,
  }));
  const inline = items.filter((item) => item.id !== "contact");
  const contact = items.find((item) => item.id === "contact");

  // Passage en grand écran, menu ouvert : la barre en ligne prend le relais.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const onChange = () => wide.matches && menu.current?.close();
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

  return (
    <>
      <nav aria-label="Navigation principale" className="hidden items-center gap-8 lg:flex">
        <ul className="flex items-center gap-7 xl:gap-9">
          {inline.map((item) => (
            <li key={item.id}>
              <Link href={item.href} aria-current={item.current} className="site-nav-link inline-flex min-h-11 items-center text-[0.9rem] font-medium">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        {contact ? (
          <Link href={contact.href} aria-current={contact.current} className="site-button site-button-solid">
            Me contacter
          </Link>
        ) : null}
      </nav>

      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => menu.current?.showModal()}
        className="site-button site-button-solid cursor-pointer lg:hidden"
      >
        Menu
      </button>
      <dialog
        ref={menu}
        aria-label="Menu"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="site-menu site-dark m-0 h-dvh max-h-none w-full max-w-none bg-ink text-white"
      >
        <div className="site-shell flex min-h-full flex-col pb-8 pt-3">
          <div className="flex justify-end">
            <button type="button" onClick={close} className="site-button site-button-light cursor-pointer">
              <X aria-hidden="true" className="size-4" strokeWidth={2} />
              Fermer
            </button>
          </div>
          <nav aria-label="Navigation principale (menu)" className="my-auto py-6">
            <ul className="flex flex-col">
              {items.map((item, index) => (
                <li key={item.id} className="site-menu-item" style={{ "--order": index } as React.CSSProperties}>
                  <Link
                    href={item.href}
                    onClick={close}
                    aria-current={item.current}
                    className={cn("site-display flex min-h-14 items-center py-1.5 text-[clamp(2.4rem,11vw,4rem)]", item.current ? "text-white" : "text-ash")}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </dialog>
    </>
  );
}
