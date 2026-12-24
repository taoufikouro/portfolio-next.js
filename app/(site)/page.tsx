import type { Metadata } from "next";

import { HomeHero } from "@/components/site/HomeHero";
import {
  AboutSection,
  ArticlesSection,
  ContactSection,
  JourneySection,
  ProjectsSection,
  SkillsSection,
} from "@/components/site/home/Sections";
import { siteNameOf } from "@/lib/public/content";
import {
  getPublicArticles,
  getPublicEducations,
  getPublicProfile,
  getPublicProjects,
  getPublicSkills,
  getPublicTechnologies,
} from "@/lib/public/queries";
import { openGraphImages } from "@/lib/public/site";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPublicProfile();
  const name = siteNameOf(profile);
  const title = profile.jobTitle ? `${name} — ${profile.jobTitle}` : name;
  return {
    title: { absolute: title },
    alternates: { canonical: "/" },
    openGraph: { title, images: openGraphImages(profile.photo, name) },
  };
}

/**
 * Accueil en une page (E66) : le titre professionnel autour du réseau, puis,
 * en défilant, un aperçu de chaque section (à propos, projets, parcours,
 * compétences, articles, contact), cibles des ancres de la navigation (E67).
 * Les pages complètes ne s'ouvrent que par le bouton « Voir plus » de chaque
 * section. Tout vient de la base.
 */
export default async function HomePage() {
  const [profile, projects, educations, skills, technologies, articles] = await Promise.all([
    getPublicProfile(),
    getPublicProjects(),
    getPublicEducations(),
    getPublicSkills(),
    getPublicTechnologies(),
    getPublicArticles(),
  ]);

  return (
    <main id="contenu">
      <HomeHero profile={profile} projects={projects} />
      <AboutSection profile={profile} />
      <ProjectsSection projects={projects} />
      <JourneySection educations={educations} />
      <SkillsSection skillCount={skills.length} technologies={technologies} />
      <ArticlesSection articles={articles} />
      <ContactSection profile={profile} />
    </main>
  );
}
