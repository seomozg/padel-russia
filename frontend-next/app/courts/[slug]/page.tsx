import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cache } from "react";
import { api, Court, CitySummary, isNotFoundError } from "@/lib/api";
import JsonLd from "@/components/JsonLd";
import Breadcrumbs, { breadcrumbJsonLd } from "@/components/Breadcrumbs";
import CourtCard from "@/components/CourtCard";
import CourtDetailClient from "@/components/CourtDetailClient";
import { cityIn } from "@/lib/city-cases";
import { buildDescription, truncate } from "@/lib/seo";
import { courtsWord } from "@/lib/plural";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://padel-russia.online";

interface CourtDetailPageProps {
  params: { slug: string };
}

/**
 * Корт нужен и в generateMetadata, и в самой странице: cache() схлопывает
 * два обращения в один запрос к бэкенду.
 *
 * notFound() — только при настоящем 404 от бэкенда. Любая другая ошибка
 * (429 от лимитера, 5xx, сеть) пробрасывается: Next отдаст 500, и краулер
 * не выбросит живую страницу из индекса, как это было при «catch → notFound».
 *
 * Устаревшие слаги (после переезда БД адреса клубов стали длиннее) получают
 * 301 на актуальный адрес, если он определяется однозначно.
 */
const loadCourt = cache(async (slug: string): Promise<Court> => {
  try {
    return await api.getCourt(slug);
  } catch (error) {
    if (!isNotFoundError(error)) throw error;

    const actualSlug = await api.findCourtSlugRedirect(slug);
    if (actualSlug && actualSlug !== slug) {
      permanentRedirect(`/courts/${encodeURIComponent(actualSlug)}`);
    }

    notFound();
  }
});

/** Городская страница /padel-korty/<slug> — для хлебных крошек и перелинковки. */
async function findCityPage(city: string): Promise<CitySummary | null> {
  try {
    const cities = await api.getCities();
    return cities.find((item) => item.city === city) ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: CourtDetailPageProps): Promise<Metadata> {
  const court = await loadCourt(params.slug);

  const title = truncate(`${court.name} — падел-корт ${cityIn(court.city)}`, 60);
  const description = buildDescription([
    court.description ? truncate(court.description, 90) : null,
    `${court.name} — падел-корт ${cityIn(court.city)}.`,
    `Адрес: ${court.address}.`,
    court.workingHours ? `Часы работы: ${court.workingHours}.` : null,
    court.phone ? `Телефон: ${court.phone}.` : null,
  ]);

  return {
    title,
    description,
    alternates: { canonical: `/courts/${court.slug}` },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/courts/${court.slug}`,
      images: court.image ? [{ url: court.image, alt: court.name }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: court.image ? [court.image] : [],
    },
  };
}

export default async function CourtDetailPage({ params }: CourtDetailPageProps) {
  const court = await loadCourt(params.slug);

  const TYPE_LABELS: Record<string, string> = {
    indoor: "Крытый",
    outdoor: "Открытый",
    mixed: "Смешанный",
  };

  // Хлебные крошки ведут на городскую посадочную страницу, а не на фасетный
  // /courts?city=… — так ссылочный вес уходит на целевой URL.
  const [cityPage, cityCourts] = await Promise.all([
    findCityPage(court.city),
    api.getCourts({ city: court.city }).catch(() => [] as Court[]),
  ]);

  const cityHref = cityPage ? `/padel-korty/${cityPage.slug}` : "/padel-korty";
  const otherCourts = cityCourts.filter((item) => item.id !== court.id).slice(0, 3);

  const priceValues = (court.prices ?? [])
    .flatMap((price) => [price.weekday, price.weekend])
    .filter((value) => Number.isFinite(value) && value > 0);
  const minPrice = priceValues.length > 0 ? Math.min(...priceValues) : null;

  const hasCoordinates = Boolean(court.coordinates?.lat && court.coordinates?.lng);

  // JSON-LD: SportsActivityLocation
  const sportsActivityJsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsActivityLocation",
    "@id": `${siteUrl}/courts/${court.slug}#venue`,
    name: court.name,
    description: court.description || `${court.name} — падел-корт ${cityIn(court.city)}`,
    image: court.image,
    address: {
      "@type": "PostalAddress",
      streetAddress: court.address,
      addressLocality: court.city,
      addressCountry: "RU",
    },
    geo: hasCoordinates
      ? {
          "@type": "GeoCoordinates",
          latitude: court.coordinates!.lat,
          longitude: court.coordinates!.lng,
        }
      : undefined,
    hasMap: hasCoordinates
      ? `https://yandex.ru/maps/?pt=${court.coordinates!.lng},${court.coordinates!.lat}&z=17&l=map`
      : undefined,
    telephone: court.phone,
    priceRange: minPrice !== null ? `от ${minPrice.toLocaleString("ru")} ₽` : undefined,
    sameAs: court.sourceUrl || undefined,
    // aggregateRating без отзывов — невалидный rich result (риск санкций).
    // В БД сейчас 0 отзывов, поэтому разметка появляется только с реальными данными.
    ...(court.reviewCount > 0 && court.rating > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: court.rating,
            reviewCount: court.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    url: `${siteUrl}/courts/${court.slug}`,
  };

  // JSON-LD: BreadcrumbList
  const breadcrumbs = [
    { label: "Главная", href: "/" },
    { label: "Корты", href: "/courts" },
    { label: court.city, href: cityHref },
    { label: court.name },
  ];

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={sportsActivityJsonLd} />
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <div className="pt-16">
        <div className="container mx-auto px-4 py-4">
          <Breadcrumbs items={breadcrumbs} />
          <Link
            href={cityHref}
            className="inline-flex items-center gap-2 text-primary hover:gap-3 transition-all text-sm font-medium mb-4"
          >
            <ArrowLeft size={16} /> Все корты {cityIn(court.city)}
          </Link>
        </div>

        <CourtDetailClient court={court} typeLabels={TYPE_LABELS} />

        {otherCourts.length > 0 && (
          <section className="container mx-auto px-4 py-12">
            <h2 className="font-display font-bold text-2xl mb-6">
              Другие корты {cityIn(court.city)} — {cityCourts.length} {courtsWord(cityCourts.length)}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {otherCourts.map((item) => (
                <CourtCard key={item.id} court={item} />
              ))}
            </div>
            <Link
              href={cityHref}
              className="inline-flex items-center gap-2 mt-6 text-primary font-medium hover:gap-3 transition-all"
            >
              Смотреть все корты <ArrowLeft size={16} className="rotate-180" />
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
