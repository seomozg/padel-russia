import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api, Court, CitySummary } from "@/lib/api";
import CourtsClient from "@/components/CourtsClient";
import JsonLd from "@/components/JsonLd";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import { courtsWord } from "@/lib/plural";

/** 48 карточек на страницу: ~300 КБ HTML вместо 1,5 МБ всего каталога. */
const PER_PAGE = 48;

interface CourtsPageProps {
  searchParams: {
    city?: string;
    type?: string;
    sort?: string;
    search?: string;
    page?: string;
  };
}

export function generateMetadata({ searchParams }: CourtsPageProps): Metadata {
  const page = Number.parseInt(String(searchParams.page ?? "1"), 10) || 1;
  const hasSearch = Boolean(searchParams.search);

  return {
    title:
      page > 1
        ? `Каталог падел-кортов России — страница ${page}`
        : "Каталог падел-кортов России",
    description:
      "Полный каталог падел-кортов России: фильтры по типу корта, цены за час аренды, адреса и телефоны клубов. Более 200 клубов в 79 городах.",
    alternates: { canonical: page > 1 ? `/courts?page=${page}` : "/courts" },
    // Выдача по свободному поисковому запросу — не посадочная страница
    robots: hasSearch ? { index: false, follow: true } : { index: true, follow: true },
  };
}

export default async function CourtsPage({ searchParams }: CourtsPageProps) {
  let cities: CitySummary[] = [];

  try {
    cities = await api.getCities();
  } catch (error) {
    console.error("Failed to load cities:", error);
  }

  // Город живёт на посадочной /padel-korty/<slug>: старые фасетные URL
  // (/courts?city=Москва) отдаём постоянным редиректом, чтобы не плодить дубли.
  if (searchParams.city && !searchParams.search) {
    const match = cities.find(
      (city) => city.city === searchParams.city || city.slug === searchParams.city
    );

    if (match) {
      const params = new URLSearchParams();
      if (searchParams.type) params.set("type", searchParams.type);
      if (searchParams.sort && searchParams.sort !== "rating") params.set("sort", searchParams.sort);
      if (searchParams.page && searchParams.page !== "1") params.set("page", searchParams.page);

      const query = params.toString();
      permanentRedirect(`/padel-korty/${match.slug}${query ? `?${query}` : ""}`);
    }
  }

  let courts: Court[] = [];

  try {
    courts = await api.getCourts({
      type: searchParams.type,
      sort: searchParams.sort,
      search: searchParams.search,
    });
  } catch (error) {
    console.error("Failed to load courts:", error);
  }

  const requestedPage = Number.parseInt(String(searchParams.page ?? "1"), 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const totalPages = Math.max(1, Math.ceil(courts.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PER_PAGE;
  const visibleCourts = courts.slice(start, start + PER_PAGE);

  const buildHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (searchParams.type) params.set("type", searchParams.type);
    if (searchParams.sort && searchParams.sort !== "rating") params.set("sort", searchParams.sort);
    if (searchParams.search) params.set("search", searchParams.search);
    if (nextPage > 1) params.set("page", String(nextPage));

    const query = params.toString();
    return `/courts${query ? `?${query}` : ""}`;
  };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://padel-russia.online";
  const breadcrumbs = [{ label: "Главная", href: "/" }, { label: "Каталог кортов" }];

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Падел-корты России",
    numberOfItems: courts.length,
    itemListElement: visibleCourts.slice(0, 20).map((court, index) => ({
      "@type": "ListItem",
      position: start + index + 1,
      name: court.name,
      url: `${siteUrl}/courts/${encodeURIComponent(court.slug)}`,
    })),
  };

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={itemListJsonLd} />
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <div className="pt-20">
        <CourtsClient
          initialCourts={visibleCourts}
          citiesWithCount={cities.map((city) => ({
            name: city.city,
            count: city.count,
            slug: city.slug,
          }))}
          initialType={searchParams.type || ""}
          initialSort={searchParams.sort || "rating"}
          initialSearch={searchParams.search || ""}
          totalCount={courts.length}
        />

        <div className="container mx-auto px-4 pb-12">
          <Breadcrumbs items={breadcrumbs} />

          {totalPages > 1 && (
            <nav className="flex items-center justify-center gap-2 mt-4 flex-wrap" aria-label="Постраничная навигация">
              {currentPage > 1 && (
                <Link
                  href={buildHref(currentPage - 1)}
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
                  href={buildHref(number)}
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
                  href={buildHref(currentPage + 1)}
                  rel="next"
                  prefetch={false}
                  className="flex items-center gap-1 px-4 py-2 rounded-lg border border-border hover:border-primary transition-colors text-sm"
                >
                  Вперёд <ChevronRight size={16} />
                </Link>
              )}
            </nav>
          )}

          <p className="text-center text-sm text-muted-foreground mt-6">
            Показано {start + 1}–{start + visibleCourts.length} из {courts.length}{" "}
            {courtsWord(courts.length)}. Ищете корты в своём городе?{" "}
            <Link href="/padel-korty" className="text-primary hover:underline">
              Выберите город
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
