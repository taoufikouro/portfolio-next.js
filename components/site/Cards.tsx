import Link from "next/link";
import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";
import { formatDay, formatMonth, type PublicArticleSummary, type PublicEducation, type PublicProject, type SiteImage as SiteImageData } from "@/lib/public/content";

import { gradeLine, periodLine } from "./format";
import { SiteImage } from "./SiteImage";

/** Liste de technologies : icône et nom, sans cadre. */
export function TechList({ technologies, className }: { technologies: { name: string; icon: SiteImageData }[]; className?: string }) {
  if (technologies.length === 0) return null;
  return (
    <ul aria-label="Technologies" className={cn("flex flex-wrap gap-x-5 gap-y-2.5", className)}>
      {technologies.map((technology) => (
        <li key={technology.name} className="flex items-center gap-2 text-[0.95rem]">
          <span className="relative flex size-6 shrink-0 overflow-hidden rounded-[5px] bg-white">
            <span className="absolute inset-[3px]">
              <SiteImage image={technology.icon} alt="" sizes="24px" className="object-contain" />
            </span>
          </span>
          {technology.name}
        </li>
      ))}
    </ul>
  );
}

/** Carte d'un projet (page « Projets ») : la première occupe toute la largeur. */
export function ProjectCard({ project, wide = false, eager = false }: { project: PublicProject; wide?: boolean; eager?: boolean }) {
  return (
    <li className={cn(wide && "md:col-span-2")}>
      <Link href={`/projets/${project.slug}`} className="group block">
        <span
          data-reveal
          data-kind="cut"
          data-glint
          className={cn("site-cut relative block overflow-hidden bg-white", wide ? "aspect-[4/3] md:aspect-[21/10]" : "aspect-[4/3]")}
        >
          <SiteImage
            image={project.image}
            alt=""
            seed={project.slug}
            sizes={wide ? "(min-width: 1536px) 1440px, 100vw" : "(min-width: 768px) 50vw, 100vw"}
            eager={eager}
            className="site-zoom object-top"
          />
        </span>
        <span className="mt-5 flex items-baseline justify-between gap-6">
          <span className={cn("site-title min-w-0 [overflow-wrap:anywhere]", wide ? "text-[clamp(1.7rem,3.4vw,3rem)]" : "text-[clamp(1.5rem,2.2vw,2rem)]")}>
            <span className="site-underline">{project.title}</span>
          </span>
          {project.date ? <span className="shrink-0 text-steel">{project.date.getUTCFullYear()}</span> : null}
        </span>
        {project.technologies.length > 0 ? (
          <span className="mt-2 block text-steel">{project.technologies.map((technology) => technology.name).join(", ")}</span>
        ) : null}
      </Link>
    </li>
  );
}

/** Dates d'un article : « Publié le » et, après une republication, « Mis à jour le ». */
export function ArticleDates({ article }: { article: Pick<PublicArticleSummary, "publishedAt" | "updatedAt"> }) {
  return (
    <>
      <span>
        Publié le <time dateTime={article.publishedAt.toISOString()}>{formatDay(article.publishedAt)}</time>
      </span>
      {article.updatedAt ? (
        <span>
          Mis à jour le <time dateTime={article.updatedAt.toISOString()}>{formatDay(article.updatedAt)}</time>
        </span>
      ) : null}
    </>
  );
}

/** Ligne d'un article : dates et catégorie, titre, résumé, couverture. */
export function ArticleRow({ article, as: Title = "h2", eager = false }: { article: PublicArticleSummary; as?: "h2" | "h3"; eager?: boolean }) {
  return (
    <li data-reveal data-kind="line" className="site-line">
      <Link
        href={`/articles/${article.slug}`}
        className="group grid gap-x-10 gap-y-5 py-8 sm:py-10 md:grid-cols-[minmax(0,1fr)_13rem] md:items-center lg:grid-cols-[13rem_minmax(0,1fr)_17rem]"
      >
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-[0.95rem] text-steel md:col-span-2 lg:col-span-1 lg:flex-col lg:self-start lg:pt-2">
          {article.category ? <span className="font-medium text-ink">{article.category}</span> : null}
          <ArticleDates article={article} />
        </span>
        <div className="min-w-0">
          <Title className="site-title text-[clamp(1.6rem,3.1vw,2.75rem)] [overflow-wrap:anywhere]">
            <span className="site-underline">{article.title}</span>
          </Title>
          {article.description ? <p className="mt-3 max-w-[62ch] text-steel">{article.description}</p> : null}
        </div>
        <span data-glint className="site-cut site-cut-small relative block aspect-[16/10] overflow-hidden bg-white max-md:order-first">
          <SiteImage image={article.cover} alt="" seed={article.slug} sizes="(min-width: 768px) 272px, 100vw" eager={eager} className="site-zoom" />
        </span>
      </Link>
    </li>
  );
}

/** Formation : année d'entrée en grand, puis le détail. `full` : texte et compétences en entier. */
export function EducationEntry({ education, full = false, as: Title = "h2" }: { education: PublicEducation; full?: boolean; as?: "h2" | "h3" }) {
  const grade = gradeLine(education);
  return (
    <li data-reveal data-kind="line" className="site-line grid gap-x-12 gap-y-5 py-10 sm:py-14 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      <div className={cn(full && "lg:sticky lg:top-28 lg:self-start")}>
        <p aria-hidden="true" className="site-display text-[clamp(3.5rem,8vw,7rem)] tabular-nums">
          {education.startDate.getUTCFullYear()}
        </p>
        <p className="mt-2 text-steel">{periodLine(education)}</p>
      </div>
      <div className="min-w-0 lg:pt-3">
        <Title className="site-title text-[clamp(1.4rem,2.4vw,2.1rem)] [overflow-wrap:anywhere]">{education.title}</Title>
        <p className="mt-3 text-lg">{education.institution}</p>
        <p className="text-lg text-steel">{education.location}</p>
        {grade ? <p className="mt-4 inline-block border-b-2 border-ink pb-0.5 font-semibold">{grade}</p> : null}
        <p className={cn("mt-5 max-w-[66ch] whitespace-pre-line text-steel [overflow-wrap:anywhere]", !full && "line-clamp-3")}>{education.description}</p>
        {full && education.skills.length > 0 ? (
          <ul aria-label="Compétences acquises" className="mt-7 grid gap-x-8 sm:grid-cols-2">
            {education.skills.map((skill) => (
              <li key={skill.name} className="border-t border-chrome py-2.5">
                {skill.name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

/** Lien vers le contenu suivant, en bas d'une page de détail. */
export function NextLink({ href, title, label }: { href: string; title: string; label: string }) {
  return (
    <nav aria-label={label} className="site-shell relative z-[2] mt-24 sm:mt-36">
      <Link href={href} className="group block border-t border-chrome pt-8">
        <span className="text-lg text-steel">{label}</span>
        <span className="site-display mt-3 block text-[clamp(2rem,6vw,5.5rem)] [overflow-wrap:anywhere]">
          <span className="site-underline">{title}</span>
        </span>
      </Link>
    </nav>
  );
}

/** Date d'un projet, au mois. */
export function projectMonth(project: Pick<PublicProject, "date">): string | null {
  if (!project.date) return null;
  const text = formatMonth(project.date);
  return text[0].toUpperCase() + text.slice(1);
}

/** État vide d'une liste. */
export function EmptyList({ children, className }: { children: string; className?: string }) {
  return <p className={cn("site-line py-10 text-xl text-steel sm:text-2xl", className)}>{children}</p>;
}

export const orderStyle = (order: number) => ({ "--order": order }) as CSSProperties;
