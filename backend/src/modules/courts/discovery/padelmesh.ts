// Источник PadelMesh (padelmesh.ru): листинг клубов (data-атрибуты)
// и страница клуба (JSON-LD SportsActivityLocation).
//
// ⚠️ Каталог переехал с padelmesh.com на padelmesh.ru (02.12.2026): старый домен
// отдаёт 301 только на часть страниц, карточки клубов — 404. Поэтому все URL
// приводим к padelmesh.ru через normalizePadelmeshUrl (в т.ч. для записей,
// которые лежат в БД с момента до переезда).
import * as cheerio from 'cheerio';
import { CourtCandidate } from './types';
import { canonicalHoursFromListing, canonicalHoursFromSchema, inferType, mapAmenities, normalizePhone, resolveImageUrl } from './normalize';
import { isSportsLocation, parseJsonLdBlocks } from './jsonld';

export const PADELMESH_BASE = 'https://padelmesh.ru';
/** Старый домен каталога (padelmesh.com) — переписываем на актуальный. */
const LEGACY_HOST = /^https?:\/\/(?:www\.)?padelmesh\.com(?=\/|$)/i;
/** Легаси-локаль в пути: /ru/ru/yaroslavl/clubs/x → /yaroslavl/clubs/x. */
const LEGACY_LOCALE_PREFIX = /^\/(?:ru|en)(?:\/(?:ru|en))?(?=\/)/i;

/**
 * Канонический URL клуба PadelMesh: относительный → абсолютный,
 * старый домен → padelmesh.ru, легаси-локаль из пути — вон.
 * Некорректный URL → null (вызывающий код отбрасывает такую запись).
 */
export function normalizePadelmeshUrl(url: string | null | undefined): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;

  let absolute: string;
  if (trimmed.startsWith('//')) absolute = `https:${trimmed}`;
  else if (trimmed.startsWith('/')) absolute = `${PADELMESH_BASE}${trimmed}`;
  else if (/^https?:\/\//i.test(trimmed)) absolute = trimmed;
  else absolute = `${PADELMESH_BASE}/${trimmed}`;

  const canonical = absolute.replace(LEGACY_HOST, PADELMESH_BASE);

  let parsed: URL;
  try {
    parsed = new URL(canonical);
  } catch {
    return null;
  }

  // Чужие домены (в БД поле общее для всех источников) не трогаем
  if (!/(^|\.)padelmesh\.ru$/i.test(parsed.hostname)) {
    return canonical.replace(/[?#].*$/, '').replace(/\/+$/, '');
  }

  parsed.pathname = parsed.pathname.replace(LEGACY_LOCALE_PREFIX, '').replace(/\/+$/, '');
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString().replace(/\/+$/, '');
}

/**
 * Адрес клуба в формате каталога «Город, улица, дом».
 * В JSON-LD PadelMesh город продублирован в streetAddress
 * («Фестивальная 2А, Москва») — убираем его из улицы и ставим первым сегментом.
 */
export function formatPadelmeshAddress(street: string, locality: string): string | null {
  const city = (locality || '').trim();
  const segments = (street || '')
    .split(',')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .filter((segment) => {
      if (!city) return true;
      const bare = segment.replace(/^(?:г\.?\s*|город\s+)/i, '').trim();
      return bare.toLowerCase() !== city.toLowerCase();
    });

  const body = segments.join(', ');
  if (!city) return body || null;
  if (!body) return city;
  return `${city}, ${body}`;
}
/** Листинг PadelMesh: <li data-club-url … data-latitude …> — координаты, часы, тип, фото. */
export function parsePadelmeshListing(html: string): CourtCandidate[] {
  const $ = cheerio.load(html);
  const items: CourtCandidate[] = [];

  $('li[data-club-url]').each((_, el) => {
    const node = $(el);
    const name = (node.attr('data-name') || '').trim();
    const city = (node.attr('data-city') || '').trim();
    const clubUrl = (node.attr('data-club-url') || '').trim();
    const lat = parseFloat(node.attr('data-latitude') || '');
    const lng = parseFloat(node.attr('data-longitude') || '');
    if (!name || !clubUrl || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

    let courtsCount: number | null = null;
    try {
      const tags: unknown[] = JSON.parse(node.attr('data-balloon-tags') || '[]');
      for (const tag of tags) {
        const match = String(tag).match(/(\d+)\s*корт/i);
        if (match) {
          courtsCount = parseInt(match[1], 10);
          break;
        }
      }
    } catch {
      /* нет тегов — не страшно */
    }

    // Относительные URL ломали axios («Invalid URL») → резолвим, заглушки каталога отбрасываем
    let photo = resolveImageUrl(node.attr('data-photo-url'), PADELMESH_BASE);
    if (photo) photo = photo.replace('/small/', '/large/');
    // Если фото нет даже у каталога — берём логотип с карты (data-pin-image, есть у всех)
    const image = photo || resolveImageUrl(node.attr('data-pin-image'), PADELMESH_BASE);

    // Источник записи приводим к канону: относительный → абсолютный, .com → .ru
    const sourceUrl = normalizePadelmeshUrl(clubUrl);
    if (!sourceUrl) return;

    items.push({
      source: 'padelmesh',
      sourceUrl,
      name,
      city,
      address: null,
      coordinates: { lat, lng },
      type: inferType(node.attr('data-filter-court_types') || ''),
      phone: null,
      workingHours: canonicalHoursFromListing(node.attr('data-filter-working_hours')),
      description: null,
      image,
      amenities: [],
      courtsCount,
    });
  });

  return items;
}

export interface PadelmeshClubDetails {
  address: string | null;
  phone: string | null;
  description: string | null;
  image: string | null;
  amenities: string[];
  workingHours: string | null;
}

/** Страница клуба PadelMesh: JSON-LD SportsActivityLocation. */
export function parsePadelmeshClub(html: string): PadelmeshClubDetails | null {
  const location = parseJsonLdBlocks(html).find(isSportsLocation);
  if (!location) return null;

  const address = location.address || {};
  const street = String(address.streetAddress || '').trim();
  const locality = String(address.addressLocality || '').trim();

  const images = Array.isArray(location.image) ? location.image : [location.image];
  const image = resolveImageUrl(typeof images[0] === 'string' ? images[0] : null, PADELMESH_BASE);

  return {
    address: formatPadelmeshAddress(street, locality),
    phone: normalizePhone(location.telephone),
    description: location.description ? String(location.description).trim() : null,
    image,
    amenities: mapAmenities(location.amenityFeature),
    workingHours: canonicalHoursFromSchema(location.openingHoursSpecification),
  };
}
