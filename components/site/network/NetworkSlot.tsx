import { getImageProps } from "next/image";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { SiteImage } from "@/lib/public/content";

import type { BuiltName } from "./formations";
import { PHOTO_HEIGHT, PHOTO_WIDTH } from "./photo";

/**
 * Emplacement du réseau de neurones dans la page : un cadre vide (décor), que
 * `NetworkStage` mesure pour y placer le réseau, dans la formation voulue.
 * Plusieurs emplacements par page : le réseau passe de l'un à l'autre au
 * défilement. Sans WebGL ni JavaScript, une image fixe s'y affiche (site.css).
 */
export function NetworkSlot({ formation, className }: { formation: BuiltName; className?: string }) {
  return <div aria-hidden="true" data-network={formation} className={cn("network-slot pointer-events-none", className)} />;
}

/**
 * Photo que le réseau redessine en neurones. `children` est la vraie photo : elle
 * reste dans la page (repli, lecteurs d'écran), masquée quand le réseau prend le relais.
 */
export function NetworkPortrait({ photo, className, children }: { photo: SiteImage; className?: string; children: ReactNode }) {
  const source = photo.isDefault ? undefined : getImageProps({ src: photo.src, alt: "", width: PHOTO_WIDTH, height: PHOTO_HEIGHT }).props.src;
  return (
    <div className={cn("relative", className)}>
      <div aria-hidden="true" data-network={source ? "portrait" : "halo"} data-network-photo={source} className="network-slot pointer-events-none absolute -inset-y-[8%] inset-x-0" />
      <div className="network-photo relative z-[2] mx-auto w-[86%]">{children}</div>
    </div>
  );
}
