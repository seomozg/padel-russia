import {
  DEFAULT_PRICE_SLOT,
  buildCourtIdentity,
  buildPriceSearchQuery,
  describePrices,
  hasPrices,
  hasSuspiciousNotes,
  isPlausibleCourtPrice,
  meetsConfidence,
  mergePrices,
  normalizeConfidence,
  normalizeParsedPrices,
  parseModelJson,
  parsePriceNumber,
  parsePriceResponse,
} from './pricing-utils';

const COURT = {
  name: 'Падел Парк',
  city: 'Череповец',
  address: 'Череповец, Октябрьский проспект, 25А',
};

const COURT_WITHOUT_ADDRESS = {
  name: 'Go Padel',
  city: 'Ярославль',
  address: 'Ярославль, адрес не указан',
};

describe('buildCourtIdentity / buildPriceSearchQuery', () => {
  it('собирает название, город и улицу без дубля города', () => {
    expect(buildCourtIdentity(COURT)).toBe('Падел Парк, Череповец, Октябрьский проспект, 25А');
  });

  it('не тащит заглушку «адрес не указан» в запрос', () => {
    expect(buildCourtIdentity(COURT_WITHOUT_ADDRESS)).toBe('Go Padel, Ярославль');
  });

  it('добавляет поисковый смысл к идентичности клуба', () => {
    expect(buildPriceSearchQuery(COURT_WITHOUT_ADDRESS)).toBe(
      'Go Padel, Ярославль — цена аренды падел-корта за час, будни и выходные'
    );
  });
});

describe('parsePriceNumber', () => {
  it('понимает числа, «2 500 ₽», «от 2000», диапазоны', () => {
    expect(parsePriceNumber(2500)).toBe(2500);
    expect(parsePriceNumber('2 500 ₽')).toBe(2500);
    expect(parsePriceNumber('от 2000 ₽/час')).toBe(2000);
    expect(parsePriceNumber('2000–2500 ₽/час')).toBe(2000);
    expect(parsePriceNumber('1 500,50')).toBe(1500.5);
  });

  it('возвращает null для нечисловых значений', () => {
    expect(parsePriceNumber('по запросу')).toBeNull();
    expect(parsePriceNumber(null)).toBeNull();
    expect(parsePriceNumber(undefined)).toBeNull();
    expect(parsePriceNumber(NaN)).toBeNull();
  });
});

describe('isPlausibleCourtPrice', () => {
  it('отсекает мусор и опечатки вне диапазона 300…30000 ₽/час', () => {
    expect(isPlausibleCourtPrice(299)).toBe(false);
    expect(isPlausibleCourtPrice(300)).toBe(true);
    expect(isPlausibleCourtPrice(2500)).toBe(true);
    expect(isPlausibleCourtPrice(30000)).toBe(true);
    expect(isPlausibleCourtPrice(30001)).toBe(false);
    expect(isPlausibleCourtPrice(0)).toBe(false);
    expect(isPlausibleCourtPrice('дорого')).toBe(false);
  });
});

describe('normalizeConfidence / meetsConfidence', () => {
  it('приводит уверенность к low/medium/high', () => {
    expect(normalizeConfidence('high')).toBe('high');
    expect(normalizeConfidence('Средняя')).toBe('medium');
    expect(normalizeConfidence('высокий')).toBe('high');
    expect(normalizeConfidence('что-то')).toBe('low');
    expect(normalizeConfidence(undefined)).toBe('low');
  });

  it('сравнивает с порогом --min-confidence', () => {
    expect(meetsConfidence('high', 'medium')).toBe(true);
    expect(meetsConfidence('medium', 'medium')).toBe(true);
    expect(meetsConfidence('low', 'medium')).toBe(false);
  });
});

describe('normalizeParsedPrices', () => {
  it('оставляет только правдоподобные слоты и целые рубли', () => {
    const slots = normalizeParsedPrices([
      { time: 'Будни 07:00–17:00', weekday: '2 500 ₽', weekend: 3300 },
      { time: 'Вечер', weekday: 3200, weekend: '3 500' },
    ]);
    expect(slots).toEqual([
      { time: 'Будни 07:00–17:00', weekday: 2500, weekend: 3300 },
      { time: 'Вечер', weekday: 3200, weekend: 3500 },
    ]);
  });

  it('выбрасывает слоты с нулями, мусором и вне диапазона', () => {
    expect(
      normalizeParsedPrices([
        { time: 'Ночь', weekday: 0, weekend: 0 },
        { time: 'Опечатка', weekday: 99999, weekend: 3300 },
        { time: 'Половина', weekday: 2500, weekend: null },
        'не объект',
        null,
      ])
    ).toEqual([]);
  });

  it('дедупит слоты по времени и подставляет подпись по умолчанию', () => {
    const slots = normalizeParsedPrices([
      { weekday: 2000, weekend: 3000 },
      { time: '', weekday: 2200, weekend: 3200 },
      { time: 'стандарт', weekday: 2400, weekend: 3400 },
    ]);
    expect(slots).toHaveLength(1);
    expect(slots[0]).toEqual({ time: DEFAULT_PRICE_SLOT, weekday: 2000, weekend: 3000 });
  });

  it('устойчив к не-массиву', () => {
    expect(normalizeParsedPrices(null)).toEqual([]);
    expect(normalizeParsedPrices('[]')).toEqual([]);
    expect(normalizeParsedPrices({})).toEqual([]);
  });
});


describe('parseModelJson / parsePriceResponse', () => {
  it('достаёт JSON из ```json-забора и из текста с пояснениями', () => {
    expect(parseModelJson('```json\n{"found":true}\n```')).toEqual({ found: true });
    expect(parseModelJson('Вот результат: {"found":false,"prices":[]} — всё.')).toEqual({
      found: false,
      prices: [],
    });
  });

  it('возвращает null, если JSON нет', () => {
    expect(parseModelJson(null)).toBeNull();
    expect(parseModelJson('')).toBeNull();
    expect(parseModelJson('цену найти не удалось')).toBeNull();
  });

  it('разбирает боевой ответ Perplexity', () => {
    const offer = parsePriceResponse(
      '{"found":true,"weekday":2500,"weekend":3300,"prices":[{"time":"День","weekday":2500,"weekend":3300}],' +
        '"confidence":"medium","source_url":"https://padelpark.pro/","notes":"цены со страницы клуба"}'
    );
    expect(offer).toEqual({
      found: true,
      prices: [{ time: 'День', weekday: 2500, weekend: 3300 }],
      confidence: 'medium',
      sourceUrl: 'https://padelpark.pro/',
      notes: 'цены со страницы клуба',
    });
  });

  it('found=false, если слотов нет, и отбрасывает невалидный source_url', () => {
    const offer = parsePriceResponse('{"found":true,"prices":[],"source_url":"padelpark.pro"}');
    expect(offer!.found).toBe(false);
    expect(offer!.prices).toEqual([]);
    expect(offer!.sourceUrl).toBeNull();
  });
});

describe('mergePrices / hasPrices / describePrices', () => {
  const existing = [{ time: 'День', weekday: 2000, weekend: 3000 }];

describe('hasSuspiciousNotes', () => {
  it('ловит признания модели о подставленных ценах', () => {
    expect(hasSuspiciousNotes('выходные отдельно не указаны, принята та же цена')).toBe(true);
    expect(hasSuspiciousNotes('цена выходных не найдена')).toBe(true);
    expect(hasSuspiciousNotes('подставлена цена будней')).toBe(true);
  });

  it('не мешает нормальным пояснениям', () => {
    expect(hasSuspiciousNotes('цены с официального сайта клуба')).toBe(false);
    expect(hasSuspiciousNotes('слоты сопоставлены по времени суток')).toBe(false);
    expect(hasSuspiciousNotes(null)).toBe(false);
  });
});

  const incoming = [{ time: 'Вечер', weekday: 3000, weekend: 4000 }];

  it('не перетирает уже заполненные цены без --force', () => {
    expect(mergePrices(existing, incoming)).toEqual(existing);
    expect(mergePrices(existing, incoming, { force: true })).toEqual(incoming);
  });

  it('заполняет пустые и не затирает непустые пустотой', () => {
    expect(mergePrices([], incoming)).toEqual(incoming);
    expect(mergePrices(null, incoming)).toEqual(incoming);
    expect(mergePrices(existing, [])).toEqual(existing);
  });

  it('hasPrices отсекает мусор из БД', () => {
    expect(hasPrices([])).toBe(false);
    expect(hasPrices(null)).toBe(false);
    expect(hasPrices([{ time: 'День', weekday: 0, weekend: 0 }])).toBe(false);
    expect(hasPrices(existing)).toBe(true);
  });

  it('describePrices даёт минимальную цену для лога', () => {
    expect(describePrices([])).toBe('нет цен');
    expect(describePrices(existing)).toBe('от 2000 ₽/час, слотов: 1');
  });
});
