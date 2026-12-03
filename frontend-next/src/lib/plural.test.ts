import { describe, it, expect } from "vitest";
import { citiesWord, clubsWord, courtsWord, pluralRu } from "./plural";

describe("pluralRu", () => {
  it("выбирает форму по последней цифре", () => {
    expect(pluralRu(1, ["корт", "корта", "кортов"])).toBe("корт");
    expect(pluralRu(2, ["корт", "корта", "кортов"])).toBe("корта");
    expect(pluralRu(4, ["корт", "корта", "кортов"])).toBe("корта");
    expect(pluralRu(5, ["корт", "корта", "кортов"])).toBe("кортов");
    expect(pluralRu(9, ["корт", "корта", "кортов"])).toBe("кортов");
  });

  it("обрабатывает исключения 11–14", () => {
    expect(pluralRu(11, ["корт", "корта", "кортов"])).toBe("кортов");
    expect(pluralRu(12, ["корт", "корта", "кортов"])).toBe("кортов");
    expect(pluralRu(13, ["корт", "корта", "кортов"])).toBe("кортов");
    expect(pluralRu(14, ["корт", "корта", "кортов"])).toBe("кортов");
    expect(pluralRu(111, ["корт", "корта", "кортов"])).toBe("кортов");
    expect(pluralRu(112, ["корт", "корта", "кортов"])).toBe("кортов");
  });

  it("обрабатывает числа больше двадцати", () => {
    expect(pluralRu(21, ["корт", "корта", "кортов"])).toBe("корт");
    expect(pluralRu(22, ["корт", "корта", "кортов"])).toBe("корта");
    expect(pluralRu(25, ["корт", "корта", "кортов"])).toBe("кортов");
    expect(pluralRu(101, ["корт", "корта", "кортов"])).toBe("корт");
  });

  it("работает с нулём", () => {
    expect(pluralRu(0, ["корт", "корта", "кортов"])).toBe("кортов");
  });
});

describe("готовые слова", () => {
  it("склоняет «корты», «клубы», «города»", () => {
    expect(courtsWord(45)).toBe("кортов");
    expect(courtsWord(1)).toBe("корт");
    expect(courtsWord(3)).toBe("корта");
    expect(clubsWord(2)).toBe("клуба");
    expect(clubsWord(45)).toBe("клубов");
    expect(citiesWord(79)).toBe("городов");
    expect(citiesWord(21)).toBe("город");
  });
});
