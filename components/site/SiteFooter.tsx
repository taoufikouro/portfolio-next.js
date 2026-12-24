import Link from "next/link";

import type { PublicProfile } from "@/lib/public/content";

import { SITE_LINKS } from "./links";
import { Mark } from "./Mark";

/** Pied de page : nom et titre, ancres vers les sections de l'accueil (E67), liens du profil. */
export function SiteFooter({ profile }: { profile: PublicProfile }) {
  const external = [
    profile.githubUrl ? { href: profile.githubUrl, label: "GitHub" } : null,
    profile.linkedinUrl ? { href: profile.linkedinUrl, label: "LinkedIn" } : null,
    profile.resumeHref ? { href: profile.resumeHref, label: "CV" } : null,
  ].filter((link): link is { href: string; label: string } => link !== null);

  return (
    <footer className="site-shell relative z-[2] mt-28 pb-8 sm:mt-40">
      <div className="flex flex-col gap-x-16 gap-y-10 border-t border-chrome pt-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4">
          <Mark className="size-9 shrink-0" />
          <div>
            <p className="font-semibold tracking-[-0.01em]">{profile.fullName || "Portfolio"}</p>
            {profile.jobTitle ? <p className="text-steel">{profile.jobTitle}</p> : null}
          </div>
        </div>
        <nav aria-label="Sections de l'accueil">
          <ul className="flex flex-wrap gap-x-7">
            {SITE_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="site-nav-link inline-flex min-h-11 items-center lg:min-h-8">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {external.length > 0 ? (
          <nav aria-label="Liens externes">
            <ul className="flex flex-wrap gap-x-7">
              {external.map((link) => (
                <li key={link.label}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className="site-nav-link inline-flex min-h-11 items-center lg:min-h-8">
                    {link.label}
                    <span className="sr-only"> (nouvel onglet)</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </footer>
  );
}
