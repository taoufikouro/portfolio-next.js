import type { Metadata, Viewport } from "next";
import { Geologica } from "next/font/google";

import { NetworkStage } from "@/components/site/network/NetworkStage";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteMotion } from "@/components/site/SiteMotion";
import { SmoothScroll } from "@/components/site/SmoothScroll";
import { VisitTracker } from "@/components/site/VisitTracker";
import { siteNameOf } from "@/lib/public/content";
import { getPublicProfile } from "@/lib/public/queries";
import { absoluteUrl, openGraphImages, siteUrl } from "@/lib/public/site";

import "./site.css";

/**
 * Police du site public : Geologica, variable, avec son axe de taille des
 * angles (`SHRP`) pour les titres ; servie par next/font.
 */
const geologica = Geologica({
  subsets: ["latin", "latin-ext"],
  axes: ["SHRP"],
  variable: "--font-geologica",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPublicProfile();
  const name = siteNameOf(profile);
  const description = profile.bio || profile.jobTitle || name;
  return {
    metadataBase: new URL(siteUrl),
    title: { default: name, template: `%s | ${name}` },
    description,
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: name,
      images: openGraphImages(profile.photo, name),
    },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  themeColor: "#eceef0",
  colorScheme: "light",
};

export default async function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const profile = await getPublicProfile();
  const person = profile.fullName
    ? {
        "@context": "https://schema.org",
        "@type": "Person",
        name: profile.fullName,
        jobTitle: profile.jobTitle || undefined,
        description: profile.bio || undefined,
        image: profile.photo.isDefault ? undefined : profile.photo.src,
        url: siteUrl,
        sameAs: [profile.githubUrl, profile.linkedinUrl].filter(Boolean),
        mainEntityOfPage: absoluteUrl("/profil"),
      }
    : null;

  return (
    <div className={`site-root ${geologica.variable} min-h-dvh`}>
      <a href="#contenu" className="skip-link">
        Aller au contenu
      </a>
      <NetworkStage />
      <noscript>
        <style>{".network-slot[data-network]{background-image:var(--network-image)}"}</style>
      </noscript>
      <SiteHeader name={profile.fullName} />
      {children}
      <SiteFooter profile={profile} />
      <SiteMotion />
      <SmoothScroll />
      <VisitTracker />
      {person ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }} />
      ) : null}
    </div>
  );
}
