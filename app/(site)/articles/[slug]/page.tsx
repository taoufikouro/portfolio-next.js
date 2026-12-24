import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MarkdownPreview } from "@/components/admin/MarkdownPreview";
import { ArticleDates, NextLink } from "@/components/site/Cards";
import { DetailHeader } from "@/components/site/DetailHeader";
import { SiteImage } from "@/components/site/SiteImage";
import { followingOf } from "@/lib/public/content";
import { getPublicArticle, getPublicArticles } from "@/lib/public/queries";
import { absoluteUrl, openGraphImages } from "@/lib/public/site";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getPublicArticles()).map((article) => ({ slug: article.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getPublicArticle((await params).slug);
  if (!article) return { title: "Article introuvable" };
  return {
    title: article.title,
    description: article.description || undefined,
    alternates: { canonical: `/articles/${article.slug}` },
    openGraph: {
      type: "article",
      title: article.title,
      description: article.description || undefined,
      publishedTime: article.publishedAt.toISOString(),
      modifiedTime: (article.updatedAt ?? article.publishedAt).toISOString(),
      authors: article.author ? [article.author] : undefined,
      images: openGraphImages(article.cover, article.title),
    },
  };
}

/**
 * Article publié, dans sa version publiée. Un brouillon (ou un slug inconnu) répond 404.
 * Sans couverture, aucune image n'est affichée (pas d'image par défaut).
 */
export default async function ArticlePage({ params }: Props) {
  const [article, articles] = await Promise.all([params.then(({ slug }) => getPublicArticle(slug)), getPublicArticles()]);
  if (!article) notFound();
  const next = followingOf(articles, article.slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.description || undefined,
    datePublished: article.publishedAt.toISOString(),
    dateModified: (article.updatedAt ?? article.publishedAt).toISOString(),
    author: article.author ? { "@type": "Person", name: article.author } : undefined,
    image: article.cover.isDefault ? undefined : absoluteUrl(article.cover.src),
    mainEntityOfPage: absoluteUrl(`/articles/${article.slug}`),
  };

  return (
    <main id="contenu">
      <article>
        <DetailHeader title={article.title} back={{ href: "/articles", label: "Tous les articles" }} formation="attention">
          {article.category ? <span className="font-medium text-ink">{article.category}</span> : null}
          {article.author ? <span>Par {article.author}</span> : null}
          <ArticleDates article={article} />
        </DetailHeader>

        <div className="site-shell relative z-[2]">
          {article.cover.isDefault ? null : (
            <div className="site-cut site-enter relative mb-14 aspect-[16/9] w-full overflow-hidden bg-white sm:mb-20">
              <SiteImage image={article.cover} alt="" sizes="(min-width: 1536px) 1440px, 100vw" eager />
            </div>
          )}
          <div className="mx-auto max-w-[44rem]">
            {article.description ? <p className="site-title mb-12 text-[clamp(1.4rem,2.3vw,1.9rem)] leading-[1.28]">{article.description}</p> : null}
            <MarkdownPreview content={article.content} className="site-prose [overflow-wrap:anywhere]" />
          </div>
        </div>
      </article>
      {next ? <NextLink href={`/articles/${next.slug}`} title={next.title} label="Article suivant" /> : null}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </main>
  );
}
