import { describe, it, expect } from '@jest/globals';
import { buildCitySummaries, extractPriceRange } from './city-summary';

const PRICES_JSON = JSON.stringify([
  { time: 'Утро', weekday: 1500, weekend: 1800 },
  { time: 'Вечер', weekday: 3000, weekend: 3500 },
]);

describe('extractPriceRange', () => {
  it('берёт минимум и максимум по weekday/weekend', () => {
    expect(extractPriceRange([{ weekday: 2000, weekend: 2500 }])).toEqual({ min: 2000, max: 2500 });
    expect(extractPriceRange(PRICES_JSON)).toEqual({ min: 1500, max: 3500 });
  });

  it('игнорирует нули, мусор и пустые поля', () => {
    expect(extractPriceRange([{ weekday: 0, weekend: 0 }])).toBeNull();
    expect(extractPriceRange([{ weekday: null, weekend: null }])).toBeNull();
    expect(extractPriceRange([])).toBeNull();
    expect(extractPriceRange(null)).toBeNull();
    expect(extractPriceRange('не json')).toBeNull();
    expect(extractPriceRange([{ weekday: 2000, weekend: 0 }])).toEqual({ min: 2000, max: 2000 });
  });

  it('понимает цены, пришедшие строками', () => {
    expect(extractPriceRange([{ weekday: '1800', weekend: '2200' }])).toEqual({ min: 1800, max: 2200 });
  });
});

describe('buildCitySummaries', () => {
  it('группирует клубы по городам и считает количество', () => {
    const summaries = buildCitySummaries([
      { city: 'Москва', type: 'indoor' },
      { city: 'Москва', type: 'outdoor' },
      { city: 'Казань', type: 'indoor' },
    ]);

    const moscow = summaries.find((s) => s.city === 'Москва');
    expect(moscow?.count).toBe(2);
    expect(summaries.find((s) => s.city === 'Казань')?.count).toBe(1);
  });

  it('склеивает город с косметическим браком имени', () => {
    const summaries = buildCitySummaries([
      { city: 'Tюмень', type: 'indoor' },
      { city: 'Тюмень', type: 'outdoor' },
    ]);

    expect(summaries).toHaveLength(1);
    expect(summaries[0].city).toBe('Тюмень');
    expect(summaries[0].slug).toBe('tyumen');
    expect(summaries[0].count).toBe(2);
  });

  it('считает диапазон цен по всем клубам города', () => {
    const summaries = buildCitySummaries([
      { city: 'Москва', prices: [{ weekday: 2000, weekend: 2500 }] },
      { city: 'Москва', prices: PRICES_JSON },
      { city: 'Москва', prices: [{ weekday: 0, weekend: 0 }] },
    ]);

    expect(summaries[0].minPrice).toBe(1500);
    expect(summaries[0].maxPrice).toBe(3500);
  });

  it('возвращает null в ценах, если их нет ни у одного клуба', () => {
    const summaries = buildCitySummaries([{ city: 'Сочи', prices: [] }]);

    expect(summaries[0].minPrice).toBeNull();
    expect(summaries[0].maxPrice).toBeNull();
  });

  it('собирает уникальные типы в порядке indoor → outdoor → mixed', () => {
    const summaries = buildCitySummaries([
      { city: 'Уфа', type: 'mixed' },
      { city: 'Уфа', type: 'indoor' },
      { city: 'Уфа', type: 'indoor' },
      { city: 'Уфа', type: 'outdoor' },
    ]);

    expect(summaries[0].types).toEqual(['indoor', 'outdoor', 'mixed']);
  });

  it('помечает индексными только города с 2+ клубами', () => {
    const summaries = buildCitySummaries([
      { city: 'Москва' },
      { city: 'Москва' },
      { city: 'Сукко' },
    ]);

    expect(summaries.find((s) => s.city === 'Москва')?.indexable).toBe(true);
    expect(summaries.find((s) => s.city === 'Сукко')?.indexable).toBe(false);
  });

  it('берёт самую свежую дату обновления города', () => {
    const summaries = buildCitySummaries([
      { city: 'Омск', updatedAt: '2026-01-01T00:00:00.000Z' },
      { city: 'Омск', updatedAt: '2026-03-05T10:00:00.000Z' },
    ]);

    expect(summaries[0].updatedAt).toBe('2026-03-05T10:00:00.000Z');
  });

  it('сортирует города по количеству клубов', () => {
    const summaries = buildCitySummaries([
      { city: 'Казань' },
      { city: 'Москва' },
      { city: 'Москва' },
      { city: 'Москва' },
    ]);

    expect(summaries.map((s) => s.city)).toEqual(['Москва', 'Казань']);
  });

  it('не зависит от порядка входных строк', () => {
    const rows = [
      { city: 'Кола', type: 'indoor', prices: [{ weekday: 1000, weekend: 1200 }] },
      { city: 'Москва', type: 'outdoor' },
      { city: 'Кола-2', type: 'mixed' },
    ];

    expect(buildCitySummaries(rows)).toEqual(buildCitySummaries([...rows].reverse()));
  });

  it('пропускает строки без города', () => {
    expect(buildCitySummaries([{ city: '' }, { city: null }, { city: '   ' }])).toEqual([]);
  });
});
