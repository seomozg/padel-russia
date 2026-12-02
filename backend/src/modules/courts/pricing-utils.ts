// Цены аренды кортов: поисковый запрос, разбор и проверка ответа LLM,
// слияние с тем, что уже есть в БД.
//
// Формат хранения (поле Court.prices, Json): [{ time, weekday, weekend }],
// где weekday/weekend — ₽ за час аренды корта. Тот же формат читает фронт
// (CourtCard — «от X ₽», CourtDetailClient — таблица по слотам).
// Чистые функции — покрыты pricing-utils.test.ts.
import { isPlaceholderAddress } from './discovery/details';

export interface PriceSlot {
  time: string;
  weekday: number;
  weekend: number;
}

export type PriceConfidence = 'low' | 'medium' | 'high';

/** Правдоподобный диапазон цены аренды корта в час (₽): вне него — мусор/ошибка. */
export const MIN_COURT_PRICE = 300;
export const MAX_COURT_PRICE = 30000;

/** Подпись слота, если модель не дала времени (фронт печатает time как есть). */
export const DEFAULT_PRICE_SLOT = 'Стандарт';

export interface CourtPriceSource {
  name: string;
  city: string;
  address: string | null;
}

/**
 * «Padel Park Pro, Череповец, Октябрьский проспект, 25А».
 * Заглушку «<город>, адрес не указан» в запрос не тащим — она только мешает поиску.
 */
export function buildCourtIdentity(court: CourtPriceSource): string {
  const name = (court.name || '').trim();
  const city = (court.city || '').trim();
  const parts = [name, city].filter(Boolean);

  if (!isPlaceholderAddress(court.address)) {
    const address = (court.address || '').trim();
    const rest =
      city && address.toLowerCase().startsWith(city.toLowerCase())
        ? address.slice(city.length).replace(/^[,\s]+/, '')
        : address;
    if (rest) parts.push(rest);
  }

  return parts.join(', ');
}

/** Поисковый запрос для веб-поиска цен клуба. */
export function buildPriceSearchQuery(court: CourtPriceSource): string {
  return `${buildCourtIdentity(court)} — цена аренды падел-корта за час, будни и выходные`;
}

/** Число из значения модели: 2500, «2 500 ₽», «от 2000», «2000–2500 ₽/час» → 2500/2000/2000. */
export function parsePriceNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;

  const compact = value.replace(/\s+/g, '');
  const match = compact.match(/\d+(?:[.,]\d+)?/);
  if (!match) return null;

  const parsed = Number(match[0].replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

/** Цена в правдоподобном диапазоне «за час за корт». */
export function isPlausibleCourtPrice(value: unknown): boolean {
  const price = parsePriceNumber(value);
  if (price === null) return false;
  return price >= MIN_COURT_PRICE && price <= MAX_COURT_PRICE;
}

export function normalizeConfidence(value: unknown): PriceConfidence {
  const text = String(value ?? '').trim().toLowerCase();
  if (text === 'high' || text === 'высокая' || text === 'высокий') return 'high';
  if (text === 'medium' || text === 'средняя' || text === 'средний') return 'medium';
  return 'low';
}

/**
 * Слоты цен из ответа модели (и из БД): только правдоподобные значения,
 * целые рубли, без дублей по подписи времени, без выдуманных нулей.
 */
export function normalizeParsedPrices(raw: unknown): PriceSlot[] {
  if (!Array.isArray(raw)) return [];

  const slots: PriceSlot[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const source = item as Record<string, unknown>;

    const weekday = parsePriceNumber(source.weekday);
    const weekend = parsePriceNumber(source.weekend);
    if (!isPlausibleCourtPrice(weekday) || !isPlausibleCourtPrice(weekend)) continue;

    const time =
      typeof source.time === 'string' && source.time.trim() ? source.time.trim() : DEFAULT_PRICE_SLOT;
    const normalizedTime = time.toLowerCase();
    if (seen.has(normalizedTime)) continue;
    seen.add(normalizedTime);

    slots.push({
      time,
      weekday: Math.round(weekday as number),
      weekend: Math.round(weekend as number),
    });
  }

  return slots;
}

/** Есть ли у клуба хоть одна валидная цена (иначе фронт показывает «Цена по запросу»). */
export function hasPrices(prices: unknown): boolean {
  return normalizeParsedPrices(prices).length > 0;
}

/** JSON из ответа модели: снимает ```json-заборы, ищет первый объект в тексте. */
export function parseModelJson(raw: string | null | undefined): unknown | null {
  const text = (raw || '').trim();
  if (!text) return null;

  const withoutFences = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const candidates = [withoutFences];
  const start = withoutFences.indexOf('{');
  const end = withoutFences.lastIndexOf('}');
  if (start !== -1 && end > start) candidates.push(withoutFences.slice(start, end + 1));

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      /* пробуем следующий вариант */
    }
  }
  return null;
}

export interface ParsedPriceOffer {
  found: boolean;
  prices: PriceSlot[];
  confidence: PriceConfidence;
  sourceUrl: string | null;
  notes: string | null;
}

/**
 * Разбор ответа модели: {found, prices:[{time,weekday,weekend}], confidence, source_url, notes}.
 * found=true только при наличии валидного слота — пустой ответ считается «не найдено».
 */
export function parsePriceResponse(raw: string | null | undefined): ParsedPriceOffer | null {
  const parsed = parseModelJson(raw);
  if (!parsed) return null;

  const data = parsed as Record<string, unknown>;
  const prices = normalizeParsedPrices(data.prices);
  const sourceUrlRaw = typeof data.source_url === 'string' ? data.source_url.trim() : '';
  const sourceUrl = /^https?:\/\//i.test(sourceUrlRaw) ? sourceUrlRaw : null;
  const notes = typeof data.notes === 'string' ? data.notes.trim() || null : null;

  return {
    found: prices.length > 0,
    prices,
    confidence: normalizeConfidence(data.confidence),
    sourceUrl,
    notes,
  };
}

/**
 * Слияние найденных цен с тем, что уже в БД: непустые цены перетираются
 * только с --force (ручные правки из админки важнее автоматики).
 */
export function mergePrices(
  existing: unknown,
  incoming: PriceSlot[],
  options: { force?: boolean } = {}
): PriceSlot[] {
  const current = normalizeParsedPrices(existing);
  if (incoming.length === 0) return current;
  if (current.length > 0 && !options.force) return current;
  return incoming;
}

/** Короткая сводка цен для лога: «от 2000 ₽/час, слотов: 2». */
export function describePrices(slots: PriceSlot[]): string {
  if (slots.length === 0) return 'нет цен';
  const min = Math.min(...slots.map((slot) => Math.min(slot.weekday, slot.weekend)));
  return `от ${min} ₽/час, слотов: ${slots.length}`;
}

/**
 * Оговорки в notes, при которых цены нельзя писать автоматически:
 * модель сама призналась, что часть цен отсутствовала и была чем-то заменена.
 */
const SUSPICIOUS_NOTE =
  /(не указан|не указана|нет отдельной|принята та же|предполож|подстав|не найдена|не найдено)/i;

export function hasSuspiciousNotes(notes: string | null | undefined): boolean {
  return SUSPICIOUS_NOTE.test((notes || '').trim());
}


/** Уровень уверенности не ниже порога (--min-confidence). */
export function meetsConfidence(value: PriceConfidence, minimum: PriceConfidence): boolean {
  const order: Record<PriceConfidence, number> = { low: 1, medium: 2, high: 3 };
  return order[value] >= order[minimum];
}
