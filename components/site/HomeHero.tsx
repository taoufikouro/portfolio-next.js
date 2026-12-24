import Link from "next/link";
import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";
import type { PublicProfile, PublicProject } from "@/lib/public/content";

import { NetworkSlot } from "./network/NetworkSlot";
import { SiteImage } from "./SiteImage";
import { blockWidth, splitHeroTitle } from "./title";

/** Un côté du titre : un plan en perspective qui s'enfonce derrière le réseau. */
function TitleBlock({ lines, side }: { lines: string[]; side: "left" | "right" | "center" }) {
  if (lines.length === 0) return null;
  const style = { "--em": blockWidth(lines).toFixed(3), "--lines": lines.length } as CSSProperties;
  return (
    <span className={cn("hero-block", `hero-block-${side}`)} style={style}>
      <span className="hero-plane">
        {lines.map((line, index) => (
          <span key={index} className="hero-line" style={{ "--order": index } as CSSProperties}>
            {line}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Haut de l'accueil : le titre professionnel en deux plans, un cerveau
 * de neurones au centre. Une fois prêt, le réseau redessine ce titre en neurones
 * reliés au cerveau (`network/titleStage.ts`) ; ce texte reste le repli.
 * Le canevas passe devant le titre et derrière les textes
 * (z-index 0, 1, 2) : cette section ne doit pas créer de contexte
 * d'empilement.
 */
export function HomeHero({ profile, projects }: { profile: PublicProfile; projects: PublicProject[] }) {
  const title = profile.jobTitle || "Portfolio";
  const { left, right } = splitHeroTitle(title);
  const single = right.length === 0;
  const first = projects[0];

  return (
    <section aria-labelledby="home-title" className="hero">
      <h1 id="home-title" data-network-title className={cn("hero-title", single && "hero-title-single")}>
        <span className="sr-only">{[profile.fullName, profile.jobTitle].filter(Boolean).join(", ") || "Portfolio"}</span>
        <span aria-hidden="true" className="hero-words">
          <TitleBlock lines={left} side={single ? "center" : "left"} />
          <TitleBlock lines={right} side="right" />
        </span>
      </h1>
      <NetworkSlot formation="brain" className="hero-slot" />

      <div className="hero-notes site-shell">
        <div className="hero-note max-w-[23rem]" style={{ "--order": 0 } as CSSProperties}>
          {profile.bio ? (
            <div className="flex items-start gap-5">
              {profile.photo.isDefault ? null : (
                <span className="site-cut site-cut-small relative block h-24 w-20 shrink-0 overflow-hidden bg-white">
                  <SiteImage image={profile.photo} alt="" sizes="80px" eager className="object-top grayscale" />
                </span>
              )}
              <p className="line-clamp-6 text-[0.98rem] leading-[1.55]">{profile.bio}</p>
            </div>
          ) : null}
          <a href="#projets" className={cn("site-button site-button-line", profile.bio && "mt-6")}>
            Voir les projets
          </a>
        </div>

        {first ? (
          <div className="hero-note w-full max-w-[20rem]" style={{ "--order": 1 } as CSSProperties}>
            <p className="flex items-baseline gap-3">
              <span className="site-display text-6xl tabular-nums">{projects.length}</span>
              <span className="text-steel">{projects.length > 1 ? "projets publiés" : "projet publié"}</span>
            </p>
            <Link href={`/projets/${first.slug}`} data-glint className="site-cut site-cut-small group relative mt-5 block aspect-[16/8] overflow-hidden bg-ink text-white">
              <SiteImage image={first.image} alt="" seed={first.slug} sizes="320px" className="site-zoom object-top opacity-60" />
              <span className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-transparent" />
              <span className="absolute inset-x-5 bottom-4 font-semibold leading-snug">{first.title}</span>
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
