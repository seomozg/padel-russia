// Поиск цен клуба в вебе + извлечение структуры из найденного текста.
//
// Две ступени сделаны осознанно: API DeepSeek не имеет веб-поиска (в чате он
// есть, в API — нет), поэтому «спросить у DeepSeek цену по названию клуба» =
// получить выдуманные цифры. Схема:
//   1. Perplexity sonar — retrieval: находит страницы с ценами, возвращает
//      фрагменты сниппетов и список источников (citations/search_results);
//   2. DeepSeek deepseek-chat — extraction: достаёт цены ТОЛЬКО из этого текста.
// Если Perplexity недоступен (нет ключа / 402 / пустой ответ) — фолбэк:
// страница клуба из sourceUrl → DeepSeek (так же, как делали руками).
//
// Разбор и проверка ответа — в src/modules/courts/pricing-utils.ts.
import axios from 'axios';
import * as cheerio from 'cheerio';
import { httpGet } from './http';

const PERPLEXITY_URL = 'https://api.perplexity.ai/chat/completions';
const DEEPSEEK_URL = 'https://api.deepseek.com/v1/chat/completions';

/** Сколько символов заземлённого текста отдаём на извлечение (экономия токенов). */
const MAX_GROUNDED_CHARS = 8000;
/** Сколько символов страницы клуба отдаём на извлечение в фолбэке. */
const MAX_SITE_CHARS = 12000;
const MAX_CITATIONS = 8;

const RETRY_DELAYS_MS = [0, 3000, 8000];

export type PriceSearchProvider = 'perplexity' | 'site';

export interface GroundedPriceText {
  provider: PriceSearchProvider;
  /** Текст с ценами (ответ поисковика + фрагменты источников либо страница клуба). */
  text: string;
  /** URL-ы источников: попадут в pricesSource, если модель не дала свой. */
  citations: string[];
}

export function hasPerplexityKey(): boolean {
  return Boolean((process.env.PERPLEXITY_API_KEY || '').trim());
}

export function hasDeepSeekKey(): boolean {
  return Boolean((process.env.DEEPSEEK_API_KEY || '').trim());
}

/** Человекочитаемая ошибка провайдера: без баланса/ключа повторять бессмысленно. */
export function describePriceProviderError(service: string, status: number | undefined): string {
  if (status === 402) return `баланс ${service} исчерпан (402) — пополните аккаунт`;
  if (status === 401 || status === 403) return `невалидный ключ ${service} (${status})`;
  if (status === 429) return `${service}: слишком много запросов (429)`;
  if (status === undefined) return `${service}: сетевая ошибка или таймаут`;
  return `${service}: ошибка HTTP ${status}`;
}

function isRetryableStatus(status: number | undefined): boolean {
  if (status === undefined) return true; // сеть/таймаут
  if (status === 401 || status === 402 || status === 403) return false;
  return status === 429 || status >= 500;
}

/** POST с повторами только на сеть/429/5xx; 401/402 — сразу наверх. */
async function postWithRetry<T>(
  url: string,
  body: unknown,
  apiKey: string,
  service: string,
  timeout = 60000
): Promise<T> {
  let lastStatus: number | undefined;

  for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt++) {
    const delay = RETRY_DELAYS_MS[attempt];
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));

    try {
      const response = await axios.post<T>(url, body, {
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        timeout,
      });
      return response.data;
    } catch (error: any) {
      lastStatus = error.response?.status;
      if (!isRetryableStatus(lastStatus)) break;
      if (attempt < RETRY_DELAYS_MS.length - 1) {
        console.log(`   ↻ ${describePriceProviderError(service, lastStatus)}, повтор…`);
      }
    }
  }

  throw new Error(describePriceProviderError(service, lastStatus));
}

/** HTML → плоский текст (для фолбэка по странице клуба). */
export function htmlToText(html: string): string {
  const $ = cheerio.load(html);
  $('script, style, noscript').remove();
  return $.root()
    .text()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SITE_CHARS);
}

function uniqueUrls(values: Array<string | null | undefined>): string[] {
  const result: string[] = [];
  for (const value of values) {
    const url = (value || '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    if (result.includes(url)) continue;
    result.push(url);
    if (result.length >= MAX_CITATIONS) break;
  }
  return result;
}


const PRICE_SEARCH_SYSTEM_PROMPT =
  'Ты исследователь, который ищет в интернете цены аренды падел-кортов в России. ' +
  'Отвечай только фактами с найденных страниц: каждая цифра — с URL источника. Не придумывай данные.';

const PRICE_SEARCH_USER_PROMPT =
  'Найди все упоминания стоимости аренды корта в этом клубе (₽ за час): будни и выходные, ' +
  'время слотов (утро/день/вечер), дату публикации, если видна. ' +
  'Формат каждой строки: «<цена> — <за какой слот> — <URL>». ' +
  'Если цен нет, ответь ровно «ЦЕН НЕ НАЙДЕНО». Без общих рассуждений и без выдуманных чисел.';

const EXTRACTION_SYSTEM_PROMPT = [
  'Ты извлекаешь цены аренды падел-корта из предоставленного текста.',
  'Жёсткие правила:',
  '1) используй только цифры, которые явно есть в тексте — ничего не додумывай и не пересчитывай;',
  '2) цена — рубли за час аренды одного корта;',
  '3) если цены заданы сеткой (будни/выходные × время суток) — сопоставь слоты по времени суток и заполни обе цены;',
  '3а) если в источнике цена одна и прямо сказано, что она действует на все дни и время ' +
    '(например «2500 ₽/час без разделения на будни и выходные») — заполни оба поля этой ценой и укажи это в notes;',
  '3б) если цены выходных (или будней) в тексте нет и источник НЕ говорит, что цена единая — слот НЕ заполняй: ' +
    'подставлять цену одного дня вместо другого запрещено;',
  '4) если цен в тексте нет — верни found=false и пустой массив prices;',
  '5) ответ — только JSON без markdown.',
  'Формат ответа:',
  '{"found":true,"prices":[{"time":"Будни 07:00–17:00","weekday":2500,"weekend":3300}],' +
    '"confidence":"medium","source_url":"https://…","notes":"откуда взяты цифры, одной строкой"}',
  'В поле time пиши только время суток, без слова «будни»/«выходные»: ' +
    '«Утро 08:00–10:00», «День 10:00–17:00», «Вечер после 17:00», «Круглый день» (если цена одна на весь день). ' +
    'confidence: high — цены с официального сайта клуба, ' +
    'medium — с профильного каталога/агрегатора, low — из косвенного упоминания.',
].join(' ');

interface PerplexityResponse {
  choices?: Array<{ message?: { content?: string } }>;
  citations?: string[];
  search_results?: Array<{ title?: string; url?: string; snippet?: string; date?: string }>;
}

interface DeepSeekResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

/** Ступень 1а: Perplexity sonar — страницы с ценами + источники. */
async function searchWithPerplexity(query: string): Promise<GroundedPriceText | null> {
  const apiKey = (process.env.PERPLEXITY_API_KEY || '').trim();

  try {
    const data = await postWithRetry<PerplexityResponse>(
      PERPLEXITY_URL,
      {
        model: 'sonar',
        temperature: 0,
        max_tokens: 700,
        messages: [
          { role: 'system', content: PRICE_SEARCH_SYSTEM_PROMPT },
          { role: 'user', content: `${query}\n\n${PRICE_SEARCH_USER_PROMPT}` },
        ],
      },
      apiKey,
      'Perplexity'
    );

    const content = (data.choices?.[0]?.message?.content || '').trim();
    const results = data.search_results || [];
    const citations = uniqueUrls([...(data.citations || []), ...results.map((item) => item.url)]);
    const snippets = results
      .filter((item) => item.snippet)
      .map((item) => `- ${item.url || 'источник'}: ${item.snippet}`)
      .join('\n');

    const text = [content, snippets ? `ФРАГМЕНТЫ ИСТОЧНИКОВ:\n${snippets}` : '']
      .join('\n')
      .trim()
      .slice(0, MAX_GROUNDED_CHARS);

    if (!text || /^цен не найдено/i.test(content)) return null;
    return { provider: 'perplexity', text, citations };
  } catch (error: any) {
    console.error(`  ⚠️ ${error.message}`);
    return null;
  }
}

/**
 * Заземлённый текст для извлечения: сначала веб-поиск Perplexity,
 * при неудаче — страница клуба из каталога (sourceUrl).
 */
export async function fetchGroundedPriceText(
  query: string,
  fallbackSiteUrl: string | null
): Promise<GroundedPriceText | null> {
  if (hasPerplexityKey()) {
    const grounded = await searchWithPerplexity(query);
    if (grounded) return grounded;
  }

  if (!fallbackSiteUrl) return null;

  const html = await httpGet(fallbackSiteUrl);
  if (!html) return null;

  const text = htmlToText(html);
  if (!text) return null;

  return { provider: 'site', text, citations: [fallbackSiteUrl] };
}

/** Ступень 2: DeepSeek извлекает цены только из переданного текста (JSON-ответ). */
export async function extractPricesWithDeepSeek(
  grounded: GroundedPriceText
): Promise<string | null> {
  const apiKey = (process.env.DEEPSEEK_API_KEY || '').trim();

  try {
    const data = await postWithRetry<DeepSeekResponse>(
      DEEPSEEK_URL,
      {
        model: 'deepseek-chat',
        temperature: 0,
        response_format: { type: 'json_object' },
        max_tokens: 700,
        messages: [
          { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              `СПИСОК ИСТОЧНИКОВ:\n${grounded.citations.join('\n') || '—'}`,
              `ТЕКСТ:\n${grounded.text}`,
            ].join('\n\n'),
          },
        ],
      },
      apiKey,
      'DeepSeek'
    );

    const content = (data.choices?.[0]?.message?.content || '').trim();
    return content || null;
  } catch (error: any) {
    console.error(`  ⚠️ ${error.message}`);
    return null;
  }
}
