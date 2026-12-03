// Агрегаты по городам для посадочных страниц /padel-korty/<slug>.
//
// Вместо выгрузки 223 полных карточек клубов (полтора мегабайта JSON)
// фронтенд забирает лёгкий список городов: количество кортов, диапазон цен,
// типы, дату обновления и флаг «можно индексировать».
//
// Чистые функции — покрыты city-summary.test.ts.
import { normalizeCityName } from './city-name';
import { uniqueCitySlug } from './city-slug';

/** Минимум полей Court, нужный для агрегата. */
export interface CityCourtRow {
  city: string | null | undefined;
  type?: string | null;
  prices?: unknown;
  updatedAt?: Date | string | null;
}

export interface CitySummary {
  /** Каноническое имя города («Тюмень», «Санкт-Петербург»). */
  city: string;
  /** Слаг для URL: /padel-korty/<slug>. */
  slug: string;
  /** Сколько клубов в городе. */
  count: number;
  /** Минимальная цена часа аренды, ₽ (null — цен нет). */
  minPrice: number | null;
  /** Максимальная цена часа аренды, ₽ (null — цен нет). */
  maxPrice: number | null;
  /** Типы кортов в городе: indoor / outdoor / mixed. */
  types: string[];
  /** Свежесть данных — для lastmod в sitemap. */
  updatedAt: string;
  /**
   * Города с одним клубом отдаём со страницей, но закрываем от индексации:
   * иначе получаем 43 почти пустых страницы (тонкий контент).
   */
  indexable: boolean;
}

/** Минимальное число клубов, при котором город считается «полноценным». */
export const MIN_COURTS_FOR_INDEX = 2;

const TYPE_ORDER = ['indoor', 'outdoor', 'mixed'];

function toNumber(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function parsePrices(prices: unknown): any[] {
  if (Array.isArray(prices)) return prices;
  if (typeof prices !== 'string' || !prices.trim()) return [];
  try {
    const parsed = JSON.parse(prices);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Диапазон цен из JSON-поля prices: [{ weekday, weekend }]. */
export function extractPriceRange(prices: unknown): { min: number; max: number } | null {
  const values: number[] = [];

  for (const entry of parsePrices(prices)) {
    if (!entry || typeof entry !== 'object') continue;
    for (const key of ['weekday', 'weekend'] as const) {
      const value = toNumber((entry as Record<string, unknown>)[key]);
      if (value !== null) values.push(value);
    }
  }

  if (values.length === 0) return null;
  return { min: Math.min(...values), max: Math.max(...values) };
}

function toIsoDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Собирает агрегаты по городам: сортировка по числу кортов (убывание),
 * затем по алфавиту. Слаги разводятся детерминированно.
 */
export function buildCitySummaries(rows: CityCourtRow[]): CitySummary[] {
  interface Acc {
    city: string;
    count: number;
    minPrice: number | null;
    maxPrice: number | null;
    types: Set<string>;
    updatedAt: string | null;
  }

  const groups = new Map<string, Acc>();

  for (const row of rows) {
    const city = normalizeCityName(row.city);
    if (!city) continue;

    let acc = groups.get(city);
    if (!acc) {
      acc = { city, count: 0, minPrice: null, maxPrice: null, types: new Set<string>(), updatedAt: null };
      groups.set(city, acc);
    }

    acc.count += 1;
    if (row.type) acc.types.add(String(row.type));

    const range = extractPriceRange(row.prices);
    if (range) {
      acc.minPrice = acc.minPrice === null ? range.min : Math.min(acc.minPrice, range.min);
      acc.maxPrice = acc.maxPrice === null ? range.max : Math.max(acc.maxPrice, range.max);
    }

    const updatedAt = toIsoDate(row.updatedAt);
    if (updatedAt && (!acc.updatedAt || updatedAt > acc.updatedAt)) acc.updatedAt = updatedAt;
  }

  // Слаги разводим в алфавитном порядке — результат не зависит от порядка строк.
  const usedSlugs = new Set<string>();

  return [...groups.values()]
    .sort((a, b) => a.city.localeCompare(b.city, 'ru'))
    .map((acc) => {
      const types = [...acc.types].sort(
        (a, b) => TYPE_ORDER.indexOf(a) - TYPE_ORDER.indexOf(b) || a.localeCompare(b)
      );

      return {
        city: acc.city,
        slug: uniqueCitySlug(acc.city, usedSlugs),
        count: acc.count,
        minPrice: acc.minPrice,
        maxPrice: acc.maxPrice,
        types,
        updatedAt: acc.updatedAt ?? new Date(0).toISOString(),
        indexable: acc.count >= MIN_COURTS_FOR_INDEX,
      };
    })
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, 'ru'));
}
