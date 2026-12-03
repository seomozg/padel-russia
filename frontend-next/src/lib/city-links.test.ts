import { describe, it, expect } from "vitest";
import { citySlug } from "../../../backend/src/modules/cities/city-slug";

// Футер собирается на сервере и не может ходить в API за слагами,
// поэтому там захардкожены 5 городов. Тест ловит расхождение с бэкендом:
// если поменяется транслит, ссылки в футере перестанут открывать города.
const FOOTER_CITIES = [
  { name: "Москва", slug: "moskva" },
  { name: "Санкт-Петербург", slug: "sankt-peterburg" },
  { name: "Казань", slug: "kazan" },
  { name: "Сочи", slug: "sochi" },
  { name: "Екатеринбург", slug: "ekaterinburg" },
];

describe("слаги городов в футере", () => {
  it("совпадают с citySlug() бэкенда", () => {
    for (const city of FOOTER_CITIES) {
      expect(citySlug(city.name)).toBe(city.slug);
    }
  });
});
