import type { Metadata } from "next";

import { EmptyList } from "@/components/site/Cards";
import { Heading } from "@/components/site/Heading";
import { PageHero } from "@/components/site/PageHero";
import { SiteImage } from "@/components/site/SiteImage";
import { getPublicSkills, getPublicTechnologies } from "@/lib/public/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Compétences",
  description: "Compétences acquises en formation et stack technique.",
  alternates: { canonical: "/competences" },
};

const SECTION_TITLE = "text-[clamp(2.2rem,5vw,4.5rem)]";

export default async function SkillsPage() {
  const [skills, technologies] = await Promise.all([getPublicSkills(), getPublicTechnologies()]);
  return (
    <main id="contenu">
      <PageHero title="Compétences" intro="Compétences acquises en formation, et outils utilisés au quotidien." formation="graph" />

      <section aria-labelledby="stack-title" className="site-shell relative z-[2] pt-10 sm:pt-16">
        <Heading id="stack-title" text="Stack technique" className={SECTION_TITLE} />
        {technologies.length === 0 ? (
          <EmptyList className="mt-10">Aucune technologie renseignée pour le moment.</EmptyList>
        ) : (
          <ul className="mt-10 grid grid-cols-2 gap-3 sm:mt-14 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {technologies.map((technology) => (
              <li key={technology.name} data-glint className="site-cut site-cut-small relative flex aspect-square flex-col justify-between overflow-hidden bg-white p-5 sm:p-6">
                <span className="relative block size-12 sm:size-14">
                  <SiteImage image={technology.icon} alt="" sizes="56px" className="object-contain object-left" />
                </span>
                <span className="text-lg font-semibold leading-tight [overflow-wrap:anywhere]">{technology.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="skills-title" className="site-shell relative z-[2] pt-28 sm:pt-40">
        <Heading id="skills-title" text="Acquises en formation" className={SECTION_TITLE} />
        {skills.length === 0 ? (
          <EmptyList className="mt-10">Aucune compétence renseignée pour le moment.</EmptyList>
        ) : (
          <ul className="mt-10 sm:mt-14">
            {skills.map((skill) => (
              <li key={skill.name} data-reveal data-kind="line" className="site-line grid gap-x-12 gap-y-1 py-5 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-baseline">
                <p className="site-title text-[clamp(1.3rem,2.3vw,2rem)] [overflow-wrap:anywhere]">{skill.name}</p>
                {skill.educations.length > 0 ? (
                  <p className="text-[0.95rem] text-steel">
                    <span className="sr-only">Formations : </span>
                    {skill.educations.join(", ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
