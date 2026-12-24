import Image from "next/image";

import { cn } from "@/lib/cn";
import type { SiteImage as SiteImageData } from "@/lib/public/content";

import { NetworkArt } from "./NetworkArt";

/**
 * Image du site public : `next/image` en mode `fill` dans un conteneur
 * dimensionné (aucun décalage de mise en page). Chargement différé, sauf
 * l'image principale de la page (`eager`). Les SVG (icônes de la stack) sont
 * servis tels quels, sans l'optimiseur. Image manquante : avec `seed`, des
 * dessin de réseau propre au contenu (`NetworkArt`) ; sinon, l'image par défaut.
 */
export function SiteImage({
  image,
  alt,
  sizes,
  eager = false,
  seed,
  className,
}: {
  image: SiteImageData;
  alt: string;
  sizes: string;
  eager?: boolean;
  seed?: string;
  className?: string;
}) {
  if (image.isDefault && seed !== undefined) return <NetworkArt seed={seed} className={cn("absolute inset-0 size-full", className)} />;
  const unoptimized = image.isDefault || image.src.toLowerCase().endsWith(".svg");
  return (
    <Image
      src={image.src}
      alt={alt}
      fill
      sizes={sizes}
      unoptimized={unoptimized}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      className={cn("object-cover", className)}
    />
  );
}
