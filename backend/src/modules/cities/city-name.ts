// Нормализация названий городов.
//
// В БД попадают имена с косметическим браком: «Tюмень» (латинская T),
// «Ви́дное» (комбинирующее ударение U+0301), «г. Москва», двойные пробелы.
// Такой мусор ломает фильтр по городу, H1, хлебные крошки и URL
// посадочных страниц (/padel-korty/...), поэтому имя приводится к канону
// перед записью в БД и при построении агрегатов.
//
// Чистые функции — покрыты city-name.test.ts.

/** Комбинирующие знаки ударения, которыми «украшают» названия. */
const STRESS_MARKS = /[\u0300\u0301\u0302\u0303\u0304]/g;

/**
 * Латинские двойники кириллицы. Применяются ТОЛЬКО к смешанным строкам
 * (есть и кириллица, и латиница) — целиком латинские названия не трогаем.
 */
const LATIN_LOOKALIKES: Record<string, string> = {
  A: 'А',
  B: 'В',
  C: 'С',
  E: 'Е',
  H: 'Н',
  K: 'К',
  M: 'М',
  O: 'О',
  P: 'Р',
  T: 'Т',
  X: 'Х',
  Y: 'У',
  a: 'а',
  c: 'с',
  e: 'е',
  h: 'н',
  k: 'к',
  m: 'м',
  o: 'о',
  p: 'р',
  t: 'т',
  x: 'х',
  y: 'у',
};

const CYRILLIC = /[\u0400-\u04FF]/;
const LATIN = /[A-Za-z]/;

function replaceLatinLookalikes(value: string): string {
  if (!CYRILLIC.test(value) || !LATIN.test(value)) return value;
  return value.replace(/[A-Za-z]/g, (char) => LATIN_LOOKALIKES[char] ?? char);
}

/** «г. Москва» / «г.Москва» → «Москва»; «москва» → «Москва». */
function stripCityPrefix(value: string): string {
  const withoutPrefix = value.replace(/^\s*г\.\s*/i, '').trim();
  return withoutPrefix || value.trim();
}

function capitalizeFirst(value: string): string {
  const [first, ...rest] = value;
  if (!first) return value;
  const upper = first.toLocaleUpperCase('ru-RU');
  return first === upper ? value : upper + rest.join('');
}

/**
 * Каноническое имя города: без ударений, латинских двойников, префикса «г.»,
 * лишних пробелов и хвостовой пунктуации. Полностью латинские названия
 * (например, «Sochi») остаются как есть — их не транслитерируем обратно.
 */
export function normalizeCityName(raw: string | null | undefined): string {
  if (!raw) return '';

  const cleaned = replaceLatinLookalikes(String(raw).replace(STRESS_MARKS, ''))
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;]+$/g, '')
    .trim();

  if (!cleaned) return '';

  return capitalizeFirst(stripCityPrefix(cleaned));
}

/** Одинаковые ли города с точностью до нормализации («Tюмень» = «Тюмень»). */
export function sameCity(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizeCityName(a);
  const right = normalizeCityName(b);
  return left !== '' && left === right;
}
