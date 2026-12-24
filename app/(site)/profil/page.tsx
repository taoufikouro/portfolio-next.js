import type { Metadata } from "next";
import type { CSSProperties } from "react";

import { EmptyList } from "@/components/site/Cards";
import { NetworkPortrait } from "@/components/site/network/NetworkSlot";
import { paragraphs, profileLinks } from "@/components/site/format";
import { Heading } from "@/components/site/Heading";
import { SiteImage } from "@/components/site/SiteImage";
import { siteNameOf } from "@/lib/public/content";
import { getPublicProfile } from "@/lib/public/queries";
import { openGraphImages } from "@/lib/public/site";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPublicProfile();
  const name = siteNameOf(profile);
  return {
    title: "Profil",
    description: profile.bio || profile.jobTitle || undefined,
    alternates: { canonical: "/profil" },
    openGraph: { type: "profile", title: `Profil | ${name}`, images: openGraphImages(profile.photo, name) },
  };
}

export default async function ProfilePage() {
  const profile = await getPublicProfile();
  const links = profileLinks(profile);
  const about = paragraphs(profile.about);
  const empty = !profile.fullName && !profile.bio && about.length === 0;
  const longest = Math.max(...(profile.fullName || "Profil").split(/\s+/).map((word) => word.length));

  return (
    <main id="contenu">
      <header className="site-shell relative grid gap-x-16 gap-y-12 pt-8 lg:min-h-[min(52rem,88svh)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center">
        <div className="min-w-0 max-lg:order-last" style={{ "--chars": longest } as CSSProperties}>
          <Heading
            as="h1"
            onLoad
            text={profile.fullName || "Profil"}
            label={profile.fullName ? `Profil de ${profile.fullName}` : "Profil"}
            className="site-page-title"
          />
          {profile.jobTitle ? <p className="site-enter relative z-[2] mt-6 text-xl text-steel sm:text-2xl">{profile.jobTitle}</p> : null}
          {profile.email || links.length > 0 ? (
            <ul className="site-enter relative z-[2] mt-9 flex flex-wrap gap-3">
              {profile.email ? (
                <li>
                  <a href={`mailto:${profile.email}`} className="site-button site-button-solid">
                    Écrire un e-mail
                  </a>
                </li>
              ) : null}
              {links.map((link) => (
                <li key={link.label}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className="site-button site-button-line">
                    {link.label}
                    <span className="sr-only"> (nouvel onglet)</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <NetworkPortrait photo={profile.photo} className="mx-auto my-6 w-full max-w-[21rem] sm:max-w-[27rem] lg:max-w-[34rem]">
          <div data-glint className="site-cut relative aspect-[4/5] overflow-hidden bg-white">
            <SiteImage
              image={profile.photo}
              alt={profile.fullName ? `Portrait de ${profile.fullName}` : ""}
              seed="portrait"
              sizes="(min-width: 1024px) 420px, 80vw"
              eager
              className="grayscale"
            />
          </div>
        </NetworkPortrait>
      </header>

      <section aria-label="Présentation" className="site-shell relative z-[2] pt-20 sm:pt-32">
        {empty ? <EmptyList>Le profil n&apos;est pas encore renseigné.</EmptyList> : null}
        {profile.bio ? <p className="site-title max-w-[26ch] text-[clamp(1.75rem,4.4vw,4rem)] leading-[1.12] sm:max-w-[30ch]">{profile.bio}</p> : null}
        {about.length > 0 ? (
          <div className="mt-14 grid gap-5 text-lg leading-[1.7] text-steel sm:mt-20 lg:ml-[41.5%]">
            {about.map((paragraph, index) => (
              <p key={index} className="max-w-[62ch] whitespace-pre-line [overflow-wrap:anywhere]">
                {paragraph}
              </p>
            ))}
          </div>
        ) : null}
      </section>
    </main>
  );
}
