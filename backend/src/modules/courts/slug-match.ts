/**
 * Подбор актуального слага по устаревшему адресу.
 *
 * После переезда БД часть клубов получила более длинные слаги
 * (`buenos-padel` → `buenos-padel-тверь`), и старые ссылки из индекса
 * поисковиков отдают 404. Если совпадение однозначное — отдаём 301
 * на актуальный адрес, чтобы накопленный ссылочный вес не пропадал.
 * Неоднозначные совпадения (несколько клубов с таким префиксом) не трогаем.
 */
export function findUniqueSlugMatch(requested: string, slugs: string[]): string | null {
  const base = requested.replace(/-+$/, '').trim();
  if (!base) return null;

  const matches = slugs.filter((slug) => slug === base || slug.startsWith(`${base}-`));
  return matches.length === 1 ? matches[0] : null;
}
