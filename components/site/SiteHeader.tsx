import Link from "next/link";

import { Mark } from "./Mark";
import { SiteNav } from "./SiteNav";

/** Barre du site, collée en haut au défilement : nom du profil (lien vers l'accueil) et ancres des sections. */
export function SiteHeader({ name }: { name: string }) {
  return (
    <header className="site-header sticky top-0 z-40">
      <div className="site-shell">
        <div className="site-bar relative flex min-h-16 items-center justify-between gap-6">
          <Link href="/" className="inline-flex min-h-11 items-center gap-3 text-[0.95rem] font-semibold tracking-[-0.01em]">
            <Mark className="size-7 shrink-0" />
            <span>
              {name || "Accueil"}
              {name ? <span className="sr-only"> : accueil</span> : null}
            </span>
          </Link>
          <SiteNav />
        </div>
      </div>
    </header>
  );
}
