import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { MapPin, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { cache } from "react";
import { api, CitySummary, Court } from "@/lib/api";
import JsonLd from "@/components/JsonLd";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import CourtCard from "@/components/CourtCard";
import { cityIn } from "@/lib/city-cases";
import { clubsWord, courtsWord } from "@/lib/plural";
import { buildDescription, truncate } from "@/lib/seo";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://padel-russia.online";

/** Кортов на странице: 24 карточки ≈ 150 КБ HTML вместо 1,5 МБ всего каталога. */
const PER_PAGE = 24;

const TYPES = [
  { value: "", label: "Все корты" },
  { value: "indoor", label: "Крытые" },
  { value: "outdoor", label: "Открытые" },
  { value: "mixed", label: "Смешанные" },
];

const TYPE_ADJECTIVE: Record<string, string> = {
  indoor: "крытые",
  outdoor: "открытые",
  mixed: "смешанные",
};

interface CityLandingProps {
  params: { city: string };
  searchParams: { type?: string; sort?: string; page?: string };
}

interface CityMetadataProps {
  params: { city: string };
}

/**
 * Список городов нужен и в generateMetadata, и в самой странице.
 * cache() схлопывает два вызова в один запрос к бэкенду.
 *
 * Ошибку не глушим: пустой список превратил бы ЛЮБОЙ город в 404, хотя
 * виноват недоступный бэкенд. Пусть будет 500 — краулер вернётся позже.
 */
const loadCities = cache(async (): Promise<CitySummary[]> => api.getCities());

function typesPhrase(types: string[]): string | null {
  const adjectives = types.map((type) => TYPE_ADJECTIVE[type]).filter(Boolean);
  if (adjectives.length === 0) return null;
  if (adjectives.length === 1) return `${adjectives[0]} корты`;
  return `${adjectives.slice(0, -1).join(", ")} и ${adjectives[adjectives.length - 1]} корты`;
}

function pricePhrase(summary: CitySummary): string | null {
  if (summary.minPrice === null) return null;
  const min = summary.minPrice.toLocaleString("ru");
  if (summary.maxPrice === null || summary.maxPrice === summary.minPrice) {
    return `Цены за час аренды — от ${min} ₽.`;
  }
  return `Цены за час аренды — от ${min} до ${summary.maxPrice.toLocaleString("ru")} ₽.`;
}

function buildTitle(summary: CitySummary): string {
  const count = `${summary.count} ${clubsWord(summary.count)}`;
  const withPrice =
    summary.minPrice !== null
      ? `Падел-корты ${cityIn(summary.city)}: ${count}, от ${summary.minPrice.toLocaleString("ru")} ₽`
      : `Падел-корты ${cityIn(summary.city)}: ${count}`;

  if (withPrice.length <= 60) return withPrice;

  return truncate(`Падел-корты ${cityIn(summary.city)} — ${count}`, 65);
}

export async function generateMetadata({ params }: CityMetadataProps): Promise<Metadata> {
  const cities = await loadCities();
  const summary = cities.find((city) => city.slug === params.city);

  if (!summary) {
    return {
      title: "Город не найден",
      robots: { index: false, follow: false },
    };
  }

  const title = buildTitle(summary);
  const typesText = typesPhrase(summary.types);
  const description = buildDescription([
    `Падел-корты ${cityIn(summary.city)}: ${summary.count} ${clubsWord(summary.count)}.`,
    pricePhrase(summary),
    typesText ? `Есть ${typesText}.` : null,
    "Адреса, телефоны, часы работы и расположение на карте.",
  ]);

  return {
    title,
    description,
    alternates: { canonical: `/padel-korty/${summary.slug}` },
    robots: { index: summary.indexable, follow: true },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/padel-korty/${summary.slug}`,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function CityLandingPage({ params, searchParams }: CityLandingProps) {
  const cities = await loadCities();
  const summary = cities.find((city) => city.slug === params.city);

  if (!summary) notFound();

  const requestedType = String(searchParams.type ?? "");
  const type = TYPES.some((item) => item.value === requestedType && item.value !== "")
    ? requestedType
    : "";

  const requestedPage = Number.parseInt(String(searchParams.page ?? "1"), 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  // Ошибка запроса не должна выглядеть как «в городе нет кортов»:
  // пробрасываем наверх → 500, а не мягкая 200 с пустым списком.
  const courts = await api.getCourts({
    city: summary.city,
    ...(type ? { type } : {}),
    ...(searchParams.sort ? { sort: searchParams.sort } : {}),
  });

  const totalPages = Math.max(1, Math.ceil(courts.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PER_PAGE;
  const visibleCourts = courts.slice(start, start + PER_PAGE);

  /** Ссылки фильтров и пагинации — обычные ссылки, чтобы краулер их видел. */
  const buildHref = (overrides: { type?: string; page?: number } = {}) => {
    const urlParams = new URLSearchParams();
    const nextType = overrides.type ?? type;
    const nextPage = overrides.page ?? 1;

    if (nextType) urlParams.set("type", nextType);
    if (searchParams.sort && searchParams.sort !== "rating") urlParams.set("sort", searchParams.sort);
    if (nextPage > 1) urlParams.set("page", String(nextPage));

    const query = urlParams.toString();
    return `/padel-korty/${summary.slug}${query ? `?${query}` : ""}`;
  };

  const breadcrumbs = [
    { label: "Главная", href: "/" },
    { label: "Падел-корты", href: "/padel-korty" },
    { label: summary.city },
  ];

  const otherCities = cities.filter((city) => city.slug !== summary.slug).slice(0, 12);

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Падел-корты ${cityIn(summary.city)}`,
    numberOfItems: courts.length,
    itemListElement: visibleCourts.map((court, index) => ({
      "@type": "ListItem",
      position: start + index + 1,
      name: court.name,
      url: `${siteUrl}/courts/${encodeURIComponent(court.slug)}`,
    })),
  };

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `Падел-корты ${cityIn(summary.city)}`,
    url: `${siteUrl}/padel-korty/${summary.slug}`,
    description: `Каталог падел-кортов ${cityIn(summary.city)}: ${courts.length} ${courtsWord(courts.length)}.`,
    inLanguage: "ru-RU",
    about: { "@type": "Place", name: summary.city, addressCountry: "RU" },
    isPartOf: { "@type": "WebSite", name: "PadelRussia", url: siteUrl },
  };

  const typesText = typesPhrase(summary.types);

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={itemListJsonLd} />
      <JsonLd data={collectionJsonLd} />
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />

      <div className="pt-16">
        <div className="bg-card border-b border-border">
          <div className="container mx-auto px-4 py-10">
            <Breadcrumbs items={breadcrumbs} />

            <h1 className="font-display font-bold text-3xl md:text-4xl mb-3">
              Падел-корты {cityIn(summary.city)}
            </h1>

            <div className="max-w-3xl text-muted-foreground leading-relaxed space-y-3">
              <p>
                {summary.count} {clubsWord(summary.count)} с падел-кортами {cityIn(summary.city)}.
                {summary.minPrice !== null
                  ? ` Аренда корта стоит от ${summary.minPrice.toLocaleString("ru")} ₽ в час.`
                  : " Цены на аренду уточняйте у клуба."}
                {typesText ? ` Есть ${typesText}.` : ""}
              </p>
              <p>
                В карточках — адрес, телефон, часы работы и цены на аренду корта.
                Откройте клуб, чтобы посмотреть расположение на карте, или позвоните, чтобы забронировать корт.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 mt-6">
              {TYPES.map((item) => (
                <Link
                  key={item.value || "all"}
                  href={buildHref({ type: item.value, page: 1 })}
                  prefetch={false}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    type === item.value
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="container mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-6 gap-3">
            <p className="text-sm text-muted-foreground">
              {courts.length === 0
                ? "Кортов с такими параметрами не нашлось"
                : `Показано ${start + 1}–${start + visibleCourts.length} из ${courts.length} ${courtsWord(courts.length)}`}
            </p>
            {type && (
              <Link href={buildHref({ type: "", page: 1 })} prefetch={false} className="text-sm text-primary hover:underline">
                Сбросить фильтр
              </Link>
            )}
          </div>

          {visibleCourts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleCourts.map((court, index) => (
                <div
                  key={court.id}
                  className="animate-fade-up"
                  style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}
                >
                  <CourtCard court={court} />
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16">
              <p className="text-4xl mb-4">🎾</p>
              <p className="text-muted-foreground mb-6">
                Все корты {cityIn(summary.city)} смотрите без фильтров
              </p>
              <Link
                href={`/padel-korty/${summary.slug}`}
                className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-xl font-semibold"
              >
                Показать все {courtsWord(summary.count)}
              </Link>
            </div>
          )}

          {totalPages > 1 && (
            <nav className="flex items-center justify-center gap-2 mt-10 flex-wrap" aria-label="Постраничная навигация">
              {currentPage > 1 && (
                <Link
                  href={buildHref({ page: currentPage - 1 })}
                  rel="prev"
                  prefetch={false}
                  className="flex items-center gap-1 px-4 py-2 rounded-lg border border-border hover:border-primary transition-colors text-sm"
                >
                  <ChevronLeft size={16} /> Назад
                </Link>
              )}
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                <Link
                  key={number}
                  href={buildHref({ page: number })}
                  prefetch={false}
                  aria-current={number === currentPage ? "page" : undefined}
                  className={`min-w-10 text-center px-3 py-2 rounded-lg border text-sm transition-colors ${
                    number === currentPage
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:border-primary"
                  }`}
                >
                  {number}
                </Link>
              ))}
              {currentPage < totalPages && (
                <Link
                  href={buildHref({ page: currentPage + 1 })}
                  rel="next"
                  prefetch={false}
                  className="flex items-center gap-1 px-4 py-2 rounded-lg border border-border hover:border-primary transition-colors text-sm"
                >
                  Вперёд <ChevronRight size={16} />
                </Link>
              )}
            </nav>
          )}

          {otherCities.length > 0 && (
            <section className="mt-16">
              <h2 className="font-display font-bold text-2xl mb-4">Падел-корты в других городах</h2>
              <div className="flex flex-wrap gap-2">
                {otherCities.map((city) => (
                  <Link
                    key={city.slug}
                    href={`/padel-korty/${city.slug}`}
                    className="px-4 py-2 rounded-full bg-muted text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
                  >
                    <MapPin size={12} className="inline mr-1" />
                    {city.city}
                  </Link>
                ))}
                <Link
                  href="/padel-korty"
                  className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
                >
                  Все города <ArrowRight size={12} className="inline ml-1" />
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
