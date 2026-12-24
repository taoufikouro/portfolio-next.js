import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { NextLink, projectMonth, TechList } from "@/components/site/Cards";
import { DetailHeader } from "@/components/site/DetailHeader";
import { paragraphs } from "@/components/site/format";
import { SiteImage } from "@/components/site/SiteImage";
import { followingOf } from "@/lib/public/content";
import { getPublicProject, getPublicProjects } from "@/lib/public/queries";
import { openGraphImages } from "@/lib/public/site";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getPublicProjects()).map((project) => ({ slug: project.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getPublicProject((await params).slug);
  if (!project) return { title: "Projet introuvable" };
  const description = project.description.slice(0, 200);
  return {
    title: project.title,
    description,
    alternates: { canonical: `/projets/${project.slug}` },
    openGraph: { title: project.title, description, images: openGraphImages(project.image, project.title) },
  };
}

function Aside({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-chrome py-6">
      <h2 className="mb-4 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Détail d'un projet publié : description, technologies, liens ordonnés, collaborateurs. */
export default async function ProjectPage({ params }: Props) {
  const [project, projects] = await Promise.all([params.then(({ slug }) => getPublicProject(slug)), getPublicProjects()]);
  if (!project) notFound();
  const next = followingOf(projects, project.slug);
  const month = projectMonth(project);
  const text = paragraphs(project.description);

  return (
    <main id="contenu">
      <DetailHeader title={project.title} back={{ href: "/projets", label: "Tous les projets" }} formation="convolution">
        {month ? <span>{month}</span> : null}
      </DetailHeader>

      <div className="site-shell relative z-[2]">
        {/* Sans image, le cadre n'est pas rendu : pas d'image par défaut. */}
        {project.image.isDefault ? null : (
          <div className="site-cut site-enter relative mb-14 aspect-[16/10] w-full overflow-hidden bg-white sm:mb-24">
            <SiteImage image={project.image} alt="" sizes="(min-width: 1536px) 1440px, 100vw" eager className="object-top" />
          </div>
        )}

        <div className="grid gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section>
            <h2 className="sr-only">Description</h2>
            <div className="grid max-w-[62ch] gap-5 text-lg leading-[1.7] sm:text-[1.3rem] sm:leading-[1.65]">
              {text.map((paragraph, index) => (
                <p key={index} className="whitespace-pre-line [overflow-wrap:anywhere]">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>

          <div className="lg:-mt-6">
            {project.links.length > 0 ? (
              <Aside title="Liens">
                <ul className="grid gap-3">
                  {project.links.map((link, index) => (
                    <li key={`${link.label}-${link.url}`}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`site-button w-full justify-between ${index === 0 ? "site-button-solid" : "site-button-line"}`}
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">{link.label}</span>
                        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                        <span className="sr-only"> (nouvel onglet)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Aside>
            ) : null}

            {project.technologies.length > 0 ? (
              <Aside title="Technologies">
                <TechList technologies={project.technologies} />
              </Aside>
            ) : null}

            {project.collaborators.length > 0 ? (
              <Aside title="Collaborateurs">
                <ul className="flex flex-wrap gap-x-6">
                  {project.collaborators.map((collaborator) => (
                    <li key={collaborator.name}>
                      {collaborator.profileUrl ? (
                        <a href={collaborator.profileUrl} target="_blank" rel="noopener noreferrer" className="site-nav-link inline-flex min-h-11 items-center">
                          {collaborator.name}
                          <span className="sr-only"> (profil, nouvel onglet)</span>
                        </a>
                      ) : (
                        <span className="inline-flex min-h-11 items-center">{collaborator.name}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </Aside>
            ) : null}
          </div>
        </div>
      </div>
      {next ? <NextLink href={`/projets/${next.slug}`} title={next.title} label="Projet suivant" /> : null}
    </main>
  );
}
