import type { CSSProperties, ReactNode } from "react";

import type { BuiltName } from "./network/formations";
import { NetworkSlot } from "./network/NetworkSlot";
import { Heading } from "./Heading";

/**
 * En-tête des pages intérieures : titre à gauche, réseau à droite. Chaque page
 * a son architecture (convolution, séquence, graphe, attention…) : le réseau
 * s'y recâble en arrivant de la page précédente.
 */
export function PageHero({
  title,
  label,
  intro,
  formation,
  children,
}: {
  title: string;
  /** Texte du titre pour les technologies d'assistance (par défaut : `title`). */
  label?: string;
  intro?: string;
  formation: BuiltName;
  children?: ReactNode;
}) {
  // Le mot le plus long tient dans la colonne du titre, à gauche du réseau.
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  return (
    <header className="site-shell relative">
      <div className="flex min-h-[26rem] flex-col justify-end pb-10 pt-[62vw] sm:min-h-[min(38rem,76svh)] sm:pb-16 sm:pt-24 lg:pr-[38%]">
        <NetworkSlot
          formation={formation}
          className="absolute right-0 top-2 h-[60vw] w-full sm:inset-y-0 sm:left-auto sm:right-[1%] sm:h-full sm:w-[46%] lg:w-[40%]"
        />
        <div style={{ "--chars": longest } as CSSProperties}>
          <Heading as="h1" onLoad text={title} label={label} className="site-page-title" />
        </div>
        {intro ? <p className="site-enter relative z-[2] mt-6 max-w-[34rem] text-lg text-steel sm:max-lg:max-w-[50%] sm:text-xl">{intro}</p> : null}
        {children ? <div className="site-enter relative z-[2] mt-8 sm:max-lg:max-w-[50%]">{children}</div> : null}
      </div>
    </header>
  );
}
