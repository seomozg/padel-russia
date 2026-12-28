import type { Metadata } from "next";
import { api, ArticleListItem } from "@/lib/api";
import NewsClient from "@/components/NewsClient";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://padel-russia.online";

export const metadata: Metadata = {
  title: "Новости и статьи о паделе",
  description:
    "Статьи и новости о падел-теннисе в России и мире: турниры, советы, тренды, материалы для начинающих и новости клубов.",
  alternates: { canonical: "/news" },
};

interface NewsPageProps {
  searchParams: { category?: string };
}

export default async function NewsPage({ searchParams }: NewsPageProps) {
  // Список статей больше не глотает ошибку: пустая лента новостей с кодом 200
  // выглядит для поисковика как «на сайте нет контента» — отдаём 500.
  // fields=list — без content: 161 статья весит ~40 КБ вместо ~500 КБ.
  // Раньше /news показывал только 10 статей (limit по умолчанию на бэкенде).
  const articles = await api.getArticleList({ limit: 1000 });

  const breadcrumbs = [{ label: "Главная", href: "/" }, { label: "Новости" }];

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Новости и статьи о паделе",
    url: `${siteUrl}/news`,
    description:
      "Статьи и новости о падел-теннисе в России и мире: турниры, советы, тренды, начинающим, новости клубов.",
    inLanguage: "ru-RU",
    isPartOf: { "@type": "WebSite", name: "PadelRussia", url: siteUrl },
  };

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={collectionJsonLd} />
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <div className="pt-20">
        <div className="container mx-auto px-4 pt-4">
          <Breadcrumbs items={breadcrumbs} />
        </div>
        <NewsClient
          initialArticles={articles}
          initialCategory={searchParams.category || "Все"}
        />
      </div>
    </div>
  );
}
