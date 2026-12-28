import { describe, it, expect } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import {
  createRateLimiters,
  isInternalIp,
  normalizeIp,
  readRateLimitSettings,
} from './rate-limit';

const appWith = (env: NodeJS.ProcessEnv) => {
  const app = express();
  // Как в index.ts: за nginx стоит один прокси, реальный клиент — в X-Forwarded-For
  app.set('trust proxy', 1);
  const { read, write } = createRateLimiters(env);
  app.use(read);
  app.use(write);
  app.get('/ping', (_req, res) => {
    res.json({ ok: true });
  });
  app.post('/mutate', (_req, res) => {
    res.json({ ok: true });
  });
  return app;
};

describe('normalizeIp', () => {
  it('снимает IPv4-mapped префикс IPv6', () => {
    expect(normalizeIp('::ffff:172.18.0.3')).toBe('172.18.0.3');
    expect(normalizeIp('203.0.113.5')).toBe('203.0.113.5');
  });

  it('устойчив к пустым значениям', () => {
    expect(normalizeIp(undefined)).toBe('');
    expect(normalizeIp(null)).toBe('');
    expect(normalizeIp('')).toBe('');
  });
});

describe('isInternalIp', () => {
  it('узнаёт Docker- и локальные сети', () => {
    expect(isInternalIp('172.18.0.3')).toBe(true);
    expect(isInternalIp('::ffff:172.18.0.3')).toBe(true);
    expect(isInternalIp('127.0.0.1')).toBe(true);
    expect(isInternalIp('10.1.2.3')).toBe(true);
    expect(isInternalIp('192.168.1.10')).toBe(true);
    expect(isInternalIp('::1')).toBe(true);
    expect(isInternalIp('fd00::1')).toBe(true);
  });

  it('не считает внутренними публичные адреса', () => {
    expect(isInternalIp('203.0.113.5')).toBe(false);
    expect(isInternalIp('8.8.8.8')).toBe(false);
    expect(isInternalIp('172.32.0.1')).toBe(false);
    expect(isInternalIp(undefined)).toBe(false);
  });
});

describe('readRateLimitSettings', () => {
  it('берёт значения по умолчанию', () => {
    const settings = readRateLimitSettings({});
    expect(settings.readMax).toBe(600);
    expect(settings.writeMax).toBe(60);
  });

  it('читает пороги из окружения и игнорирует мусор', () => {
    expect(readRateLimitSettings({ RATE_LIMIT_READ_MAX: '1000' }).readMax).toBe(1000);
    expect(readRateLimitSettings({ RATE_LIMIT_WRITE_MAX: '30' }).writeMax).toBe(30);
    expect(readRateLimitSettings({ RATE_LIMIT_READ_MAX: 'abc' }).readMax).toBe(600);
    expect(readRateLimitSettings({ RATE_LIMIT_READ_MAX: '0' }).readMax).toBe(600);
    expect(readRateLimitSettings({ RATE_LIMIT_WRITE_MAX: '-5' }).writeMax).toBe(60);
  });
});

describe('createRateLimiters', () => {
  it('считает лимит по реальному клиенту из X-Forwarded-For и отдаёт 429', async () => {
    const app = appWith({ RATE_LIMIT_READ_MAX: '3' });

    for (let i = 0; i < 3; i += 1) {
      await request(app).get('/ping').set('X-Forwarded-For', '203.0.113.5').expect(200);
    }

    const blocked = await request(app).get('/ping').set('X-Forwarded-For', '203.0.113.5');
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();

    // Чужой IP в тот же бакет не попадает
    await request(app).get('/ping').set('X-Forwarded-For', '203.0.113.6').expect(200);
  });

  it('не лимитирует внутренний трафик (SSR-фронтенд и сам хост)', async () => {
    const app = appWith({ RATE_LIMIT_READ_MAX: '1', RATE_LIMIT_WRITE_MAX: '1' });

    // Без X-Forwarded-For запросы приходят с 127.0.0.1 — приватный адрес
    for (let i = 0; i < 5; i += 1) {
      await request(app).get('/ping').expect(200);
      await request(app).post('/mutate').expect(200);
    }
  });

  it('мутации имеют свой жёсткий лимит, не мешая читающим запросам', async () => {
    const app = appWith({ RATE_LIMIT_WRITE_MAX: '1' });

    await request(app).post('/mutate').set('X-Forwarded-For', '203.0.113.7').expect(200);
    await request(app).post('/mutate').set('X-Forwarded-For', '203.0.113.7').expect(429);
    // GET с того же адреса живёт по своему счётчику
    await request(app).get('/ping').set('X-Forwarded-For', '203.0.113.7').expect(200);
  });
});
