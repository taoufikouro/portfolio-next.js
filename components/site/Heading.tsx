import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";

/**
 * Grand titre dont les mots montent derrière un cache, l'un après l'autre.
 * `onLoad` : dès l'affichage de la page (titre de page) ; sinon quand il
 * arrive à l'écran. Le texte lu par les technologies d'assistance est entier.
 */
export function Heading({
  text,
  label,
  as: Tag = "h2",
  id,
  onLoad = false,
  className,
}: {
  text: string;
  label?: string;
  as?: "h1" | "h2";
  id?: string;
  onLoad?: boolean;
  className?: string;
}) {
  return (
    <Tag id={id} data-reveal={onLoad ? undefined : ""} className={cn("site-display site-heading", onLoad && "site-heading-now", className)}>
      <span className="sr-only">{label ?? text}</span>
      <span aria-hidden="true">
        {text.split(/\s+/).map((word, index) => (
          <span key={index}>
            {index > 0 ? " " : null}
            <span className="site-mask">
              <span className="site-mask-word" style={{ "--order": Math.min(index, 8) } as CSSProperties}>
                {word}
              </span>
            </span>
          </span>
        ))}
      </span>
    </Tag>
  );
}
