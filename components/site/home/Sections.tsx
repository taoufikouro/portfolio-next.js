import Link from "next/link";
import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";
import type { PublicArticleSummary, PublicEducation, PublicProfile, PublicProject, SiteImage as SiteImageData } from "@/lib/public/content";

import { ArticleRow, EducationEntry, EmptyList, TechList } from "../Cards";
import { CopyEmail } from "../CopyEmail";
import { NetworkPortrait, NetworkSlot } from "../network/NetworkSlot";
import { paragraphs, plural, profileLinks } from "../format";
import { Heading } from "../Heading";
import { SiteImage } from "../SiteImage";

// Sections de l'accueil (E66, E67). Chacune montre un aperçu de son contenu
// (tiré de la base) et se termine par « Voir plus », seul accès à la page
// complète. Toutes les sections sont toujours présentes, pour que chaque
// ancre de la navigation mène quelque part : sans contenu, un état vide
// s'affiche. Les `NetworkSlot` placent le réseau de neurones, qui se
// réarrangent d'une section à l'autre.
//
// Empilement : le canevas est en z-index 1 ; les contenus passent devant
// (`z-[2]`), les grands titres derrière.

/** Taille des aperçus de l'accueil (le reste est sur la page complète). */
export const PREVIEW = { projects: 3, educations: 2, technologies: 6, articles: 3 } as const;

const HEADING_SIZE = "text-[clamp(3.2rem,10.5vw,9.5rem)]";

/**
 * Bouton « Voir plus » de fin de section : seul chemin vers la page complète
 * (E67). `context` complète le nom accessible (« Voir plus : tous les projets ») ;
 * `summary` indique ce que l'aperçu montre (« 3 projets sur 6 »).
 */
function MoreButton({ href, context, summary, light = false }: { href: string; context: string; summary?: string; light?: boolean }) {
  return (
    <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mt-14">
      <Link href={href} className={cn("site-button", light ? "site-button-light" : "site-button-solid")}>
        Voir plus
        <span className="sr-only"> : {context}</span>
      </Link>
      {summary ? <p className={light ? "text-ash" : "text-steel"}>{summary}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// À propos
// ---------------------------------------------------------------------------

export function AboutSection({ profile }: { profile: PublicProfile }) {
  // La bio est déjà en haut de l'accueil : elle ne revient ici que si « À propos » est vide.
  const about = paragraphs(profile.about || profile.bio).slice(0, 2);
  return (
    <section id="a-propos" aria-labelledby="a-propos-title" className="site-shell relative pt-24 max-sm:!scroll-mt-0 sm:!scroll-mt-[-1rem] sm:pt-40">
      <Heading id="a-propos-title" text="À propos" className={HEADING_SIZE} />
      <div className="mt-12 grid gap-x-16 gap-y-20 sm:mt-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:gap-x-28">
        <div className="relative z-[2] min-w-0">
          {about.length > 0 ? (
            <div className="grid max-w-[62ch] gap-5 text-lg leading-[1.7] text-steel">
              {about.map((paragraph, index) => (
                <p key={index} className="line-clamp-6 whitespace-pre-line [overflow-wrap:anywhere]">
                  {paragraph}
                </p>
              ))}
            </div>
          ) : (
            <EmptyList>Le profil n&apos;est pas encore renseigné.</EmptyList>
          )}
          <MoreButton href="/profil" context="profil complet" />
        </div>
        <NetworkPortrait photo={profile.photo} className="mx-auto w-full max-w-[21rem] self-center sm:max-w-[27rem] lg:-mt-44 lg:max-w-[34rem]">
          <div data-reveal data-kind="cut" data-glint className="site-cut relative aspect-[4/5] overflow-hidden bg-white">
            <SiteImage
              image={profile.photo}
              alt={profile.fullName ? `Portrait de ${profile.fullName}` : ""}
              seed="portrait"
              sizes="(min-width: 1024px) 400px, 80vw"
              className="grayscale"
            />
          </div>
        </NetworkPortrait>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Projets
// ---------------------------------------------------------------------------

/**
 * Bloc noir : fond au bord supérieur taillé, projets en panneaux
 * qui se posent l'un sur l'autre au défilement (grands écrans).
 */
export function ProjectsSection({ projects }: { projects: PublicProject[] }) {
  const shown = projects.slice(0, PREVIEW.projects);
  const scope = { "--timelines": shown.map((_, index) => `--panel-${index}`).join(", ") || "none" } as CSSProperties;
  return (
    <section id="projets" aria-labelledby="projets-title" className="site-obsidian site-dark relative z-[3] mt-28 text-white sm:mt-44">
      <div data-network-cover className="site-shell pb-28 pt-24 sm:pb-44 sm:pt-32">
        <Heading id="projets-title" text="Projets" className={HEADING_SIZE} />
        {shown.length === 0 ? (
          <p className="mt-10 border-t border-white/20 py-10 text-xl text-ash sm:text-2xl">Aucun projet publié pour le moment.</p>
        ) : (
          <>
            <ol className="site-panels mt-12 grid gap-6 sm:mt-20" style={scope}>
              {shown.map((project, index) => (
                <li
                  key={project.slug}
                  className="site-panel"
                  style={{ "--index": index, "--self": `--panel-${index}`, "--next": index < shown.length - 1 ? `--panel-${index + 1}` : "none" } as CSSProperties}
                >
                  <Link href={`/projets/${project.slug}`} data-glint className="site-panel-face group">
                    <div className="flex min-w-0 flex-col p-6 sm:p-10 lg:justify-between lg:p-12">
                      <div>
                        <h3 className="site-title text-[clamp(1.8rem,3.5vw,3.3rem)] [overflow-wrap:anywhere]">
                          <span className="site-underline">{project.title}</span>
                        </h3>
                        <p className="mt-5 line-clamp-4 max-w-[52ch] text-ash sm:text-lg">{project.description}</p>
                      </div>
                      <TechList technologies={project.technologies.slice(0, 6)} className="mt-8" />
                    </div>
                    <div className="relative min-h-56 overflow-hidden max-lg:order-first max-lg:aspect-[16/10]">
                      <SiteImage image={project.image} alt="" seed={project.slug} sizes="(min-width: 1024px) 55vw, 100vw" className="site-zoom object-left-top" />
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
            <MoreButton href="/projets" context="tous les projets" summary={`${shown.length} sur ${plural(projects.length, "projet")}`} light />
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Parcours
// ---------------------------------------------------------------------------

export function JourneySection({ educations }: { educations: PublicEducation[] }) {
  const shown = educations.slice(0, PREVIEW.educations);
  return (
    <section id="parcours" aria-labelledby="parcours-title" className="site-shell relative !scroll-mt-0 pt-24 sm:!scroll-mt-[-3rem] sm:pt-36">
      <div className="relative flex min-h-[70vw] items-start sm:min-h-[24rem] sm:items-end lg:min-h-[30rem]">
        <NetworkSlot formation="sequence" className="absolute bottom-0 right-0 h-[56vw] w-[80vw] sm:h-full sm:w-[46%]" />
        <Heading id="parcours-title" text="Parcours" className={HEADING_SIZE} />
      </div>
      <div className="relative z-[2] mt-6 sm:mt-14">
        {shown.length === 0 ? (
          <EmptyList>Aucune formation renseignée pour le moment.</EmptyList>
        ) : (
          <>
            <ol>
              {shown.map((education) => (
                <EducationEntry key={`${education.title}-${education.startDate.toISOString()}`} education={education} as="h3" />
              ))}
            </ol>
            <MoreButton href="/formations" context="toutes les formations" summary={`${shown.length} sur ${plural(educations.length, "formation")}`} />
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Compétences
// ---------------------------------------------------------------------------

/**
 * Les technologies en orbite autour du réseau : l'anneau tourne avec le
 * défilement. La liste des compétences n'est affichée que sur la page complète
 * (`/competences`), atteinte par « Voir plus ».
 */
export function SkillsSection({ skillCount, technologies }: { skillCount: number; technologies: { name: string; icon: SiteImageData }[] }) {
  const shown = technologies.slice(0, PREVIEW.technologies);
  const empty = skillCount === 0 && technologies.length === 0;
  return (
    <section id="competences" aria-labelledby="competences-title" className="site-shell relative !scroll-mt-[-1rem] pt-32 sm:!scroll-mt-[-6rem] sm:pt-52">
      <Heading id="competences-title" text="Compétences" className="text-[clamp(2.9rem,10.5vw,9.5rem)]" />
      {empty ? (
        <EmptyList className="relative z-[2] mt-12">Aucune compétence renseignée pour le moment.</EmptyList>
      ) : (
        <>
          {shown.length > 0 ? (
            <div className="site-orbit relative mx-auto mt-10 sm:mt-14">
              <NetworkSlot formation="mesh" className="absolute left-1/2 top-1/2 h-[46%] w-[60%] -translate-x-1/2 -translate-y-1/2" />
              <ul aria-label="Technologies" className="absolute inset-0" style={{ "--count": shown.length } as CSSProperties}>
                {shown.map((technology, index) => (
                  <li key={technology.name} className="site-orbit-item" style={{ "--index": index } as CSSProperties}>
                    <span className="site-orbit-disc">
                      <span className="relative block size-full">
                        <SiteImage image={technology.icon} alt="" sizes="64px" className="object-contain" />
                      </span>
                    </span>
                    <span className="font-semibold">{technology.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyList className="relative z-[2] mt-12">La stack technique n&apos;est pas encore renseignée.</EmptyList>
          )}
          <div className="relative z-[2]">
            <MoreButton
              href="/competences"
              context="toutes les compétences et la stack technique"
              summary={[
                technologies.length > 0 ? `${shown.length} sur ${plural(technologies.length, "technologie")}` : null,
                skillCount > 0 ? plural(skillCount, "compétence") : null,
              ]
                .filter(Boolean)
                .join(", ")}
            />
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------

export function ArticlesSection({ articles }: { articles: PublicArticleSummary[] }) {
  const shown = articles.slice(0, PREVIEW.articles);
  return (
    <section id="articles" aria-labelledby="articles-title" className="site-shell relative !scroll-mt-[-1rem] pt-32 sm:!scroll-mt-[-6rem] sm:pt-52">
      <div className="relative flex min-h-[64vw] items-start sm:min-h-[22rem] sm:items-end lg:min-h-[27rem]">
        <NetworkSlot formation="attention" className="absolute bottom-0 right-0 h-[48vw] w-[72vw] sm:h-full sm:w-[42%]" />
        <Heading id="articles-title" text="Articles" className={HEADING_SIZE} />
      </div>
      <div className="relative z-[2] mt-6 sm:mt-14">
        {shown.length === 0 ? (
          <EmptyList>Aucun article publié pour le moment.</EmptyList>
        ) : (
          <>
            <ul>
              {shown.map((article) => (
                <ArticleRow key={article.slug} article={article} as="h3" />
              ))}
            </ul>
            <MoreButton href="/articles" context="tous les articles" summary={`${shown.length} sur ${plural(articles.length, "article")}`} />
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Contact
// ---------------------------------------------------------------------------

export function ContactSection({ profile }: { profile: PublicProfile }) {
  const links = profileLinks(profile);
  return (
    <section id="contact" aria-labelledby="contact-title" className="site-shell relative !scroll-mt-[-1rem] pt-32 sm:!scroll-mt-[-6rem] sm:pt-52">
      <div className="relative flex flex-col max-lg:pt-[29rem] lg:min-h-[min(52rem,86svh)] lg:justify-center">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[26rem] lg:inset-y-0 lg:left-auto lg:right-0 lg:h-full lg:w-[50%]">
          <NetworkSlot formation="model" className="absolute inset-0" />
        </div>
        <Heading id="contact-title" text="Contact" className={HEADING_SIZE} />
        <div className="relative z-[2] mt-8">
          <p className="max-w-[26ch] text-2xl leading-snug sm:text-3xl">Un projet, une question ou une opportunité : écrivez-moi.</p>
          {profile.email ? (
            <>
              <p className="mt-8">
                <a href={`mailto:${profile.email}`} className="group site-title inline-block py-1 text-[clamp(1.15rem,2.6vw,2.3rem)] [overflow-wrap:anywhere]">
                  <span className="site-underline site-underline-on">{profile.email}</span>
                </a>
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <CopyEmail email={profile.email} />
              </div>
            </>
          ) : null}
          {links.length > 0 ? (
            <ul className="mt-8 flex flex-wrap gap-x-8">
              {links.map((link) => (
                <li key={link.label}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className="site-nav-link inline-flex min-h-11 items-center text-lg">
                    {link.label}
                    <span className="sr-only"> (nouvel onglet)</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}
