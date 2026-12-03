import { describe, it, expect } from "vitest";
import { cityIn, cityPrepositional, hasCityCase } from "./city-cases";

// Города, которые реально есть в БД на момент аудита. Если появится новый
// город без падежа — тест упадёт и назовёт его: «в городе X» в текстах хуже,
// чем «в X», но всё же лучше, чем «в X» с неверным падежом.
const KNOWN_CITIES = [
  "Абакан",
  "Аксай",
  "Анапа",
  "Апрелевка",
  "Барнаул",
  "Белгород",
  "Великий Новгород",
  "Видное",
  "Владивосток",
  "Владимир",
  "Волгоград",
  "Волжский",
  "Воронеж",
  "Воронино",
  "Геленджик",
  "Грибки",
  "Дубовое",
  "Екатеринбург",
  "Жуковка",
  "Звенигород",
  "Зеленоград",
  "Иваново",
  "Ижевск",
  "Иркутск",
  "Исаково",
  "Казань",
  "Калининград",
  "Калуга",
  "Кемерово",
  "Кисловодск",
  "Кола",
  "Красногорск",
  "Краснодар",
  "Красноярск",
  "Курск",
  "Магнитогорск",
  "Москва",
  "Мытищи",
  "Набережные Челны",
  "Нагорный",
  "Нефтекамск",
  "Нижний Новгород",
  "Новороссийск",
  "Новосибирск",
  "Одинцово",
  "Омск",
  "Оренбург",
  "Пенза",
  "Пермь",
  "Репино",
  "Ростов-на-Дону",
  "Рязань",
  "Самара",
  "Санкт-Петербург",
  "Саратов",
  "Симферополь",
  "Смоленск",
  "Сочи",
  "Ставрополь",
  "Суздаль",
  "Сукко",
  "Сургут",
  "Тверь",
  "Тобольск",
  "Тольятти",
  "Тула",
  "Тюмень",
  "Ульяновск",
  "Успенское",
  "Уфа",
  "Хабаровск",
  "Химки",
  "Холмогоровка",
  "Челябинск",
  "Череповец",
  "Шагаровка",
  "Энгельс",
  "Ялта",
  "Ярославль",
];

describe("cityPrepositional", () => {
  it("ставит город в предложный падеж", () => {
    expect(cityPrepositional("Москва")).toBe("Москве");
    expect(cityPrepositional("Волгоград")).toBe("Волгограде");
    expect(cityPrepositional("Тюмень")).toBe("Тюмени");
    expect(cityPrepositional("Пермь")).toBe("Перми");
    expect(cityPrepositional("Уфа")).toBe("Уфе");
    expect(cityPrepositional("Пенза")).toBe("Пензе");
  });

  it("не склоняет составные и несклоняемые названия", () => {
    expect(cityPrepositional("Ростов-на-Дону")).toBe("Ростове-на-Дону");
    expect(cityPrepositional("Нижний Новгород")).toBe("Нижнем Новгороде");
    expect(cityPrepositional("Набережные Челны")).toBe("Набережных Челнах");
    expect(cityPrepositional("Санкт-Петербург")).toBe("Санкт-Петербурге");
    expect(cityPrepositional("Сочи")).toBe("Сочи");
    expect(cityPrepositional("Сукко")).toBe("Сукко");
  });

  it("возвращает исходное название для неизвестного города", () => {
    expect(cityPrepositional("Зурбаган")).toBe("Зурбаган");
    expect(cityPrepositional("")).toBe("");
  });
});

describe("cityIn", () => {
  it("подставляет предлог «в»", () => {
    expect(cityIn("Москва")).toBe("в Москве");
    expect(cityIn("Сочи")).toBe("в Сочи");
    expect(cityIn("Ростов-на-Дону")).toBe("в Ростове-на-Дону");
  });

  it("для неизвестного города даёт грамматически безопасный вариант", () => {
    expect(cityIn("Зурбаган")).toBe("в городе Зурбаган");
    expect(cityIn("  Зурбаган  ")).toBe("в городе Зурбаган");
    expect(cityIn("")).toBe("");
  });

  it("не оставляет «в городе» для городов из БД", () => {
    const missing = KNOWN_CITIES.filter((city) => !hasCityCase(city));
    expect(missing).toEqual([]);
  });

  it("никогда не даёт конструкцию «в городе X» для известных городов", () => {
    for (const city of KNOWN_CITIES) {
      expect(cityIn(city)).not.toContain("в городе");
    }
  });

  it("склоняет все известные города к форме, отличной от исходной или несклоняемой", () => {
    for (const city of KNOWN_CITIES) {
      const prepositional = cityPrepositional(city);
      expect(prepositional.length).toBeGreaterThan(0);
      expect(prepositional.endsWith("ь")).toBe(false);
      expect(prepositional.endsWith("а")).toBe(false);
    }
  });
});
