import type { Metadata } from "next";

import { ArticleRow, EmptyList } from "@/components/site/Cards";
import { PageHero } from "@/components/site/PageHero";
import { getPublicArticles } from "@/lib/public/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Articles",
  description: "Articles publiés : notes, apprentissages et retours d'expérience.",
  alternates: { canonical: "/articles" },
};

export default async function ArticlesPage() {
  const articles = await getPublicArticles();
  return (
    <main id="contenu">
      <PageHero title="Articles" intro="Notes, apprentissages et retours d'expérience." formation="attention" />
      <section aria-label="Liste des articles" className="site-shell relative z-[2]">
        {articles.length === 0 ? (
          <EmptyList>Aucun article publié pour le moment.</EmptyList>
        ) : (
          <ul>
            {articles.map((article, index) => (
              <ArticleRow key={article.slug} article={article} eager={index === 0} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
