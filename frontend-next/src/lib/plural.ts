// Русские числительные: «1 корт», «2 корта», «5 кортов», «21 корт», «11 кортов».
// Инлайновая логика `n < 5 ? "корта" : "кортов"` ошибается на 11–14 и 21+,
// а эти формы попадают в title, H1 и счётчики на всех страницах.

/** forms: [единственное, 2–4, 5+] */
export function pluralRu(count: number, forms: [string, string, string]): string {
  const abs = Math.abs(Math.trunc(count));
  const tail10 = abs % 10;
  const tail100 = abs % 100;

  if (tail10 === 1 && tail100 !== 11) return forms[0];
  if (tail10 >= 2 && tail10 <= 4 && (tail100 < 12 || tail100 > 14)) return forms[1];
  return forms[2];
}

/** «корт / корта / кортов». */
export function courtsWord(count: number): string {
  return pluralRu(count, ["корт", "корта", "кортов"]);
}

/** «клуб / клуба / клубов». */
export function clubsWord(count: number): string {
  return pluralRu(count, ["клуб", "клуба", "клубов"]);
}

/** «город / города / городов». */
export function citiesWord(count: number): string {
  return pluralRu(count, ["город", "города", "городов"]);
}
