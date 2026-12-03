import { describe, it, expect } from '@jest/globals';
import { citySlug, transliterateCity, uniqueCitySlug } from './city-slug';

describe('citySlug', () => {
  it('транслитерирует города в латиницу для URL', () => {
    expect(citySlug('Москва')).toBe('moskva');
    expect(citySlug('Санкт-Петербург')).toBe('sankt-peterburg');
    expect(citySlug('Ростов-на-Дону')).toBe('rostov-na-donu');
    expect(citySlug('Нижний Новгород')).toBe('nizhniy-novgorod');
    expect(citySlug('Набережные Челны')).toBe('naberezhnye-chelny');
    expect(citySlug('Южно-Сахалинск')).toBe('yuzhno-sakhalinsk');
    expect(citySlug('Хабаровск')).toBe('khabarovsk');
  });

  it('сводит ё к е и щ к shch по правилам транслита', () => {
    expect(citySlug('Королёв')).toBe('korolev');
    expect(citySlug('Щёлково')).toBe('shchelkovo');
    expect(citySlug('Мытищи')).toBe('mytishchi');
  });

  it('нормализует имя перед транслитом (брак в данных не ломает URL)', () => {
    expect(citySlug('Tюмень')).toBe('tyumen');
    expect(citySlug('Тюмень')).toBe('tyumen');
    expect(citySlug('Ви\u0301дное')).toBe('vidnoe');
    expect(citySlug('г. Москва')).toBe('moskva');
  });

  it('всегда даёт безопасный для URL слаг', () => {
    for (const city of ['Сочи', 'Энгельс', 'Репино', 'Сукко', 'Кола', 'Исаково']) {
      expect(citySlug(city)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('подстраховывается для неожиданных значений', () => {
    expect(citySlug('')).toBe('gorod');
    expect(citySlug('---')).toBe('gorod');
  });
});

describe('transliterateCity', () => {
  it('не трогает цифры и дефисы', () => {
    expect(transliterateCity('Кола-2')).toBe('kola-2');
  });
});

describe('uniqueCitySlug', () => {
  it('разводит совпавшие слаги суффиксом', () => {
    const used = new Set<string>();
    expect(uniqueCitySlug('Кола', used)).toBe('kola');
    expect(uniqueCitySlug('Кола', used)).toBe('kola-2');
    expect(uniqueCitySlug('Кола', used)).toBe('kola-3');
  });

  it('не добавляет суффикс разным городам', () => {
    const used = new Set<string>();
    expect(uniqueCitySlug('Москва', used)).toBe('moskva');
    expect(uniqueCitySlug('Казань', used)).toBe('kazan');
  });
});
