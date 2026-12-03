import { describe, it, expect } from '@jest/globals';
import { normalizeCityName, sameCity } from './city-name';

describe('normalizeCityName', () => {
  it('убирает латинские двойники кириллицы', () => {
    // В БД реально лежит «Tюмень» с латинской T — рядом с «Тюмень»
    expect(normalizeCityName('Tюмень')).toBe('Тюмень');
    expect(normalizeCityName('Москвa')).toBe('Москва');
  });

  it('убирает комбинирующие ударения', () => {
    expect(normalizeCityName('Ви\u0301дное')).toBe('Видное');
    expect(normalizeCityName('Челя\u0301бинск')).toBe('Челябинск');
  });

  it('не ломает букву й (U+0306 — не ударение)', () => {
    expect(normalizeCityName('Нижний Новгород')).toBe('Нижний Новгород');
    expect(normalizeCityName('Киров')).toBe('Киров');
  });

  it('чистит пробелы, префикс «г.» и хвостовую пунктуацию', () => {
    expect(normalizeCityName('  Москва  ')).toBe('Москва');
    expect(normalizeCityName('г. Москва')).toBe('Москва');
    expect(normalizeCityName('г.Москва')).toBe('Москва');
    expect(normalizeCityName('Казань,')).toBe('Казань');
    expect(normalizeCityName('Санкт   -   Петербург')).toBe('Санкт - Петербург');
  });

  it('поднимает регистр первой буквы', () => {
    expect(normalizeCityName('москва')).toBe('Москва');
    expect(normalizeCityName('ви́дное')).toBe('Видное');
  });

  it('оставляет полностью латинские названия как есть', () => {
    expect(normalizeCityName('Sochi')).toBe('Sochi');
  });

  it('возвращает пустую строку для пустых значений', () => {
    expect(normalizeCityName('')).toBe('');
    expect(normalizeCityName('   ')).toBe('');
    expect(normalizeCityName(null)).toBe('');
    expect(normalizeCityName(undefined)).toBe('');
  });
});

describe('sameCity', () => {
  it('считает равными города с косметическим браком', () => {
    expect(sameCity('Tюмень', 'Тюмень')).toBe(true);
    expect(sameCity('Ви\u0301дное', 'Видное')).toBe(true);
    expect(sameCity('г. Москва', 'Москва')).toBe(true);
  });

  it('различает разные города и не склеивает пустые значения', () => {
    expect(sameCity('Москва', 'Казань')).toBe(false);
    expect(sameCity('', '')).toBe(false);
    expect(sameCity(null, undefined)).toBe(false);
  });
});
