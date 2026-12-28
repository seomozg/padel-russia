import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request } from 'express';

/**
 * Лимитер запросов к API.
 *
 * Почему так, а не «100 запросов на IP за 15 минут на всё»:
 * SSR-фронтенд ходит в бэкенд из своего контейнера — для бэкенда это ОДИН IP
 * на весь сайт. Общий лимит выжигал краулер (648 URL из sitemap): страницы
 * получали 429, а страницы, трактовавшие любую ошибку как notFound(), — 404.
 *
 * Правила:
 *   - запросы из приватных сетей (контейнер фронтенда, сам хост по loopback)
 *     не лимитируются — это внутренний трафик, а не внешние пользователи;
 *   - читающие запросы лимитируются мягко (по умолчанию 600 / 5 минут на IP);
 *   - мутации (POST/PUT/DELETE) — по-прежнему жёстко (60 / 15 минут на IP),
 *     чтобы не открыть брутфорс логина и спам отзывами.
 *
 * Порог можно менять без пересборки: RATE_LIMIT_READ_MAX / RATE_LIMIT_WRITE_MAX.
 */

/** Окно и лимит читающих запросов (GET/HEAD/OPTIONS). */
const READ_WINDOW_MS = 5 * 60 * 1000;
const READ_MAX = 600;

/** Окно и лимит мутаций (POST/PUT/PATCH/DELETE). */
const WRITE_WINDOW_MS = 15 * 60 * 1000;
const WRITE_MAX = 60;

/** Приватные диапазоны IPv4: loopback, 10/8, 172.16/12 (Docker), 192.168/16. */
const PRIVATE_IPV4 = [/^10\./, /^127\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./];

/** Приватные диапазоны IPv6: loopback, unique local (fc00::/7), link-local. */
const PRIVATE_IPV6 = [/^::1$/, /^f[cd][0-9a-f]{2}:/i, /^fe80:/i];

/**
 * Express отдаёт IPv4 как «::ffff:172.18.0.3» при IPv6-сокете — снимаем префикс,
 * иначе проверки диапазонов не сработают.
 */
export function normalizeIp(ip: string | undefined | null): string {
  return (ip ?? '').replace(/^::ffff:/i, '').trim();
}

/** true — адрес принадлежит локальной/Docker-сети (внутренний трафик). */
export function isInternalIp(ip: string | undefined | null): boolean {
  const value = normalizeIp(ip);
  if (!value) return false;
  return (
    PRIVATE_IPV4.some((pattern) => pattern.test(value)) ||
    PRIVATE_IPV6.some((pattern) => pattern.test(value))
  );
}

export interface RateLimitSettings {
  readWindowMs: number;
  readMax: number;
  writeWindowMs: number;
  writeMax: number;
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function readRateLimitSettings(env: NodeJS.ProcessEnv = process.env): RateLimitSettings {
  return {
    readWindowMs: READ_WINDOW_MS,
    readMax: positiveInt(env.RATE_LIMIT_READ_MAX, READ_MAX),
    writeWindowMs: WRITE_WINDOW_MS,
    writeMax: positiveInt(env.RATE_LIMIT_WRITE_MAX, WRITE_MAX),
  };
}

function isReadMethod(req: Request): boolean {
  return req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS';
}

/** Внутренний запрос: IP из приватной сети (в trust proxy уже реальный клиент). */
function isInternalRequest(req: Request): boolean {
  return isInternalIp(req.ip ?? req.socket?.remoteAddress);
}

export interface RateLimiters {
  read: RateLimitRequestHandler;
  write: RateLimitRequestHandler;
}

export function createRateLimiters(env: NodeJS.ProcessEnv = process.env): RateLimiters {
  const settings = readRateLimitSettings(env);

  const read = rateLimit({
    windowMs: settings.readWindowMs,
    limit: settings.readMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => !isReadMethod(req) || isInternalRequest(req),
  });

  const write = rateLimit({
    windowMs: settings.writeWindowMs,
    limit: settings.writeMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => isReadMethod(req) || isInternalRequest(req),
  });

  return { read, write };
}
