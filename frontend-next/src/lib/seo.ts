// Утилиты для метатегов: длина title и description.
// Google обрезает title примерно на 580px (~60–70 символов) и description
// ~155–160 символов, Яндекс — чуть короче. Обрезка по границе слова.

/** Обрезает строку по границе слова, добавляя «…», если текст не влез. */
export function truncate(text: string, max: number): string {
  const value = (text || "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;

  const slice = value.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice;

  return `${cut.replace(/[\s,;:.—-]+$/, "")}…`;
}

/** Собирает description из частей, отбрасывая пустые и укладываясь в лимит. */
export function buildDescription(parts: (string | null | undefined)[], max = 160): string {
  const text = parts
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  return truncate(text, max);
}
