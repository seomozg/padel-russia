import type { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://padel-russia.online";
const backendUrl = process.env.BACKEND_URL || 'http://localhost:3001';

async function fetchCourts(): Promise<{ slug: string; updatedAt: string }[]> {
  try {
    const res = await fetch(`${backendUrl}/courts`, { cache: 'no-store' });
    if (!res.ok) return [];
    const courts = await res.json();
    return courts.map((c: any) => ({ slug: c.slug, updatedAt: c.updatedAt }));
  } catch {
    return [];
  }
}

async function fetchArticles(): Promise<{ slug: string; updatedAt: string }[]> {
  try {
    // limit у /articles по умолчанию = 10 — без явного лимита в sitemap попадала
    // только 10 статей из 50
    const res = await fetch(`${backendUrl}/articles?limit=1000`, { cache: 'no-store' });
    if (!res.ok) return [];
    const articles = await res.json();
    return articles.map((a: any) => ({ slug: a.slug, updatedAt: a.updatedAt }));
  } catch {
    return [];
  }
}

interface CityEntry {
  city: string;
  slug: string;
  updatedAt: string;
  indexable: boolean;
}

async function fetchCities(): Promise<CityEntry[]> {
  try {
    const res = await fetch(`${backendUrl}/cities`, { cache: 'no-store' });
    if (!res.ok) return [];
    const cities = await res.json();
    return cities.map((c: any) => ({
      city: c.city,
      slug: c.slug,
      updatedAt: c.updatedAt,
      indexable: Boolean(c.indexable),
    }));
  } catch {
    return [];
  }
}

/** Самая свежая дата из набора — lastmod для листингов и главной. */
function latestDate(dates: string[], fallback: Date): Date {
  const timestamps = dates
    .map((value) => new Date(value).getTime())
    .filter((value) => Number.isFinite(value));

  return timestamps.length > 0 ? new Date(Math.max(...timestamps)) : fallback;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [courts, articles, cities] = await Promise.all([
    fetchCourts(),
    fetchArticles(),
    fetchCities(),
  ]);

  const fallback = new Date();
  const courtsUpdated = latestDate(courts.map((court) => court.updatedAt), fallback);
  const articlesUpdated = latestDate(articles.map((article) => article.updatedAt), fallback);
  // Города без дат (пустая БД) не должны превращаться в «обновлено сейчас» —
  // иначе Google перестаёт доверять lastmod.
  const citiesUpdated = latestDate(cities.map((city) => city.updatedAt), courtsUpdated);

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: courtsUpdated,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/courts`,
      lastModified: courtsUpdated,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/padel-korty`,
      lastModified: citiesUpdated,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/news`,
      lastModified: articlesUpdated,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/map`,
      lastModified: courtsUpdated,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    {
      url: `${siteUrl}/about`,
      lastModified: courtsUpdated,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/contacts`,
      lastModified: courtsUpdated,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: courtsUpdated,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];

  // Города с одним клубом отдают noindex — в sitemap им не место
  const cityPages: MetadataRoute.Sitemap = cities
    .filter((city) => city.indexable)
    .map((city) => ({
      url: `${siteUrl}/padel-korty/${city.slug}`,
      lastModified: new Date(city.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));

  const courtPages: MetadataRoute.Sitemap = courts.map((court) => ({
    // slugs с кириллицей должны быть percent-encoded по спецификации sitemap
    url: `${siteUrl}/courts/${encodeURIComponent(court.slug)}`,
    lastModified: new Date(court.updatedAt),
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  const articlePages: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${siteUrl}/news/${encodeURIComponent(article.slug)}`,
    lastModified: new Date(article.updatedAt),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [...staticPages, ...cityPages, ...courtPages, ...articlePages];
}
