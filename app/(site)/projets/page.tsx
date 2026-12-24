import type { Metadata } from "next";

import { EmptyList, ProjectCard } from "@/components/site/Cards";
import { PageHero } from "@/components/site/PageHero";
import { getPublicProjects } from "@/lib/public/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Projets",
  description: "Projets réalisés : description, technologies, liens et collaborateurs.",
  alternates: { canonical: "/projets" },
};

export default async function ProjectsPage() {
  const projects = await getPublicProjects();
  return (
    <main id="contenu">
      <PageHero title="Projets" intro="Une sélection de projets, de l'idée à la mise en ligne." formation="convolution" />
      <section aria-label="Liste des projets" className="site-shell relative z-[2]">
        {projects.length === 0 ? (
          <EmptyList>Aucun projet publié pour le moment.</EmptyList>
        ) : (
          <ul className="grid gap-x-8 gap-y-16 md:grid-cols-2 md:gap-y-24">
            {projects.map((project, index) => (
              // Rythme : une grande, deux moyennes ; la dernière, seule sur sa ligne, s'élargit.
              <ProjectCard
                key={project.slug}
                project={project}
                wide={index % 3 === 0 || (index === projects.length - 1 && index % 3 === 1)}
                eager={index === 0}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
