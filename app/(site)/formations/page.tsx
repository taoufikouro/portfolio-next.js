import type { Metadata } from "next";

import { EducationEntry, EmptyList } from "@/components/site/Cards";
import { PageHero } from "@/components/site/PageHero";
import { getPublicEducations, getPublicProfile } from "@/lib/public/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Formations",
  description: "Parcours de formation : diplômes, établissements et compétences acquises.",
  alternates: { canonical: "/formations" },
};

export default async function EducationsPage() {
  const [educations, profile] = await Promise.all([getPublicEducations(), getPublicProfile()]);
  return (
    <main id="contenu">
      <PageHero title="Formations" intro="Diplômes, établissements et compétences acquises." formation="sequence">
        {profile.resumeHref ? (
          <a href={profile.resumeHref} target="_blank" rel="noopener noreferrer" className="site-button site-button-solid">
            Voir le CV
            <span className="sr-only"> (nouvel onglet)</span>
          </a>
        ) : null}
      </PageHero>
      <section aria-label="Liste des formations" className="site-shell relative z-[2]">
        {educations.length === 0 ? (
          <EmptyList>Aucune formation renseignée pour le moment.</EmptyList>
        ) : (
          <ol>
            {educations.map((education) => (
              <EducationEntry key={`${education.title}-${education.startDate.toISOString()}`} education={education} full />
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
