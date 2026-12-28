import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, ArrowRight } from "lucide-react";
import { api, CitySummary } from "@/lib/api";
import JsonLd from "@/components/JsonLd";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import { citiesWord, clubsWord } from "@/lib/plural";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://padel-russia.online";

export const metadata: Metadata = {
  title: "Падел-корты по городам России",
  description:
    "Все города России, где есть падел-корты: количество клубов, цены за час аренды, адреса и телефоны. Выберите свой город и найдите корт рядом.",
  alternates: { canonical: "/padel-korty" },
};

export default async function PadelCitiesPage() {
  // Ошибку не глушим: пустой список городов отдал бы 200 без контента,
  // а краулеру нужна честная 500, чтобы вернуться позже
  const cities = await api.getCities();

  const totalCourts = cities.reduce((sum, city) => sum + city.count, 0);
  const indexableCities = cities.filter((city) => city.indexable);

  const breadcrumbs = [
    { label: "Главная", href: "/" },
    { label: "Падел-корты по городам" },
  ];

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Города России с падел-кортами",
    numberOfItems: cities.length,
    itemListElement: cities.map((city, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: `Падел-корты ${city.city}`,
      url: `${siteUrl}/padel-korty/${city.slug}`,
    })),
  };

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Падел-корты по городам России",
    url: `${siteUrl}/padel-korty`,
    description: `Каталог падел-кортов в ${cities.length} ${citiesWord(cities.length)} России.`,
    inLanguage: "ru-RU",
    isPartOf: { "@type": "WebSite", name: "PadelRussia", url: siteUrl },
  };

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
              Падел-корты по городам России
            </h1>
            <p className="text-muted-foreground max-w-3xl leading-relaxed">
              {totalCourts} падел-кортов в {cities.length} {citiesWord(cities.length)} России.
              Выберите город, чтобы увидеть клубы, цены за час аренды, адреса и телефоны.
              {indexableCities.length < cities.length &&
                " В городах с одним клубом страница пока работает как справочная."}
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {cities.map((city, index) => (
              <Link
                key={city.slug}
                href={`/padel-korty/${city.slug}`}
                className="group p-5 bg-card rounded-xl border border-border hover:border-primary hover:shadow-card-hover transition-all animate-fade-up"
                style={{ animationDelay: `${Math.min(index, 12) * 0.04}s` }}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <MapPin size={16} className="text-primary shrink-0" />
                    <span className="font-semibold group-hover:text-primary transition-colors">
                      {city.city}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {city.count} {clubsWord(city.count)}
                  </span>
                </div>
                <div className="text-sm text-muted-foreground">
                  {city.minPrice !== null
                    ? `от ${city.minPrice.toLocaleString("ru")} ₽/час`
                    : "цены уточняются"}
                </div>
              </Link>
            ))}
          </div>

          {cities.length === 0 && (
            <p className="text-center text-muted-foreground py-16">
              Список городов временно недоступен. Откройте <Link href="/courts" className="text-primary hover:underline">полный каталог кортов</Link>.
            </p>
          )}

          <div className="mt-12 flex flex-wrap gap-3">
            <Link
              href="/courts"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-xl font-semibold hover:bg-primary/90 transition-colors"
            >
              Все корты России <ArrowRight size={16} />
            </Link>
            <Link
              href="/map"
              className="inline-flex items-center gap-2 bg-muted text-foreground px-6 py-3 rounded-xl font-semibold hover:bg-accent transition-colors"
            >
              <MapPin size={16} /> Корты на карте
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
