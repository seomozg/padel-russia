// Транслит названий городов в слаги для посадочных страниц /padel-korty/<slug>.
//
// Слаги считаются на бэкенде и отдаются через GET /cities — фронтенд не
// дублирует таблицу транслитерации (единственный источник истины).
//
// Чистые функции — покрыты city-slug.test.ts.
import { normalizeCityName } from './city-name';

const TRANSLIT: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

/** «Санкт-Петербург» → «sankt-peterburg», «Ростов-на-Дону» → «rostov-na-donu». */
export function transliterateCity(city: string): string {
  return city
    .toLowerCase()
    .split('')
    .map((char) => TRANSLIT[char] ?? char)
    .join('');
}

/**
 * Слаг города для URL: только [a-z0-9-], без ведущих/хвостовых дефисов.
 * Пустой результат (город из символов, которые не транслитерируются)
 * заменяется на «gorod», чтобы маршрут не ломался.
 */
export function citySlug(city: string): string {
  const slug = transliterateCity(normalizeCityName(city))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 60)
    .replace(/-+$/g, '');

  return slug || 'gorod';
}

/** Разводит совпавшие слаги («Кола»/«Кола-2») суффиксом -2, -3, … */
export function uniqueCitySlug(city: string, used: Set<string>): string {
  const base = citySlug(city);
  if (!used.has(base)) {
    used.add(base);
    return base;
  }

  let index = 2;
  let candidate = `${base}-${index}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${base}-${index}`;
  }
  used.add(candidate);
  return candidate;
}
