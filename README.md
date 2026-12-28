# Padel Russia 🏓

Каталог падел-клубов и кортов России с новостным порталом: **223 клуба** из безключевых источников, карты, отзывы, цены аренды с проверяемым источником, автоматический перевод новостей и админ-панель.

🌐 **Сайт:** [https://padel-russia.online](https://padel-russia.online)

## Возможности

- **Каталог кортов** — список клубов с фильтрами по городу/типу кортов, карточка клуба с картой, часами работы, удобствами, ценами (или «Цена по запросу»), фото и отзывами.
- **Цены аренды** — автоматическое заполнение через веб-поиск: Perplexity находит страницы с ценами, DeepSeek извлекает цифры только из найденного текста, каждая цена сохраняется с URL источника и датой проверки (`pricesSource`, `pricesUpdatedAt`).
- **Поиск новых клубов** — CLI-скрипт обходит три безключевых источника (PadelMesh, МячМяч, Федерация падела), дедуплицирует против каталога, геокодирует через Nominatim и добавляет клубы в БД — без единого платного API-ключа.
- **Новости** — парсинг RSS-лент каждые 4 часа по cron, автоматический перевод статей через DeepSeek (с идемпотентным дозаполнением), дедуп по `sourceUrl`, ручное управление публикацией в админке.
- **Отзывы и лайки** — оценка клубов, лайки отзывов, JWT-аутентификация.
- **Админ-панель** — CRUD для кортов и статей, загрузка изображений, управление публикациями.
- **SEO** — SSR на Next.js App Router, мета-теги с корректными падежами городов, JSON-LD (CollectionPage, ItemList, BreadcrumbList, SportsActivityLocation, Article), посадочные страницы городов `/padel-korty/<slug>`, sitemap с городами и реальным `lastmod`, robots.txt, HTTP/2.
- **Аналитика** — Яндекс.Метрика (включая вебвизор).

## Стек

| Слой | Технологии |
|---|---|
| Frontend | Next.js 14 (App Router, SSR), React 18, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, vitest |
| Backend | Express 5, TypeScript, Prisma + SQLite, JWT, Joi, Cheerio, node-cron, Jest |
| Инфраструктура | Docker Compose, nginx (TLS, прокси `/api` → backend, статика → frontend), Let's Encrypt |
| Внешние сервисы | Nominatim/OpenStreetMap (геокодинг), Perplexity (веб-поиск цен), DeepSeek (перевод новостей, извлечение цен), Яндекс.Карты, RSS-ленты |

## Архитектура

```mermaid
flowchart LR
    B[Браузер] -->|HTTPS| N[nginx :443]
    N -->|SSR-страницы| F[frontend-next :3000<br/>Next.js]
    N -->|/api, /upload, /images| A[backend :3001<br/>Express]
    F -->|/api → nginx| N
    A --> D[(SQLite через Prisma<br/>volume db-data)]
    A --> IMG[/volume images-data<br/>public/images/]
    C[cron каждые 4 ч<br/>scripts/cron-news.sh] --> A
```

- `frontend-next/` — публичный сайт (SSR) и страница админки (`/admin`, клиентский React).
- `backend/` — REST API (`/api/*`), модули: `courts`, `cities`, `articles`, `auth`, `reviews`, `maps`, `scraper` (RSS + перевод), `data-collector`.
- `nginx/prod.conf` — единая точка входа: `/api`, `/upload`, `/images`, `/health` → backend; остальное → frontend.

## Структура репозитория

```
padel-russia/
├── backend/                 # Express API + Prisma + Jest
│   ├── src/modules/         # бизнес-модули (courts, cities, scraper, auth, …)
│   │   ├── cities/          # нормализация названий, транслит-слаги, агрегаты для /padel-korty
│   │   └── courts/discovery/# парсеры 3 источников, нормализация, дедуп (с юнит-тестами)
│   └── scripts/             # CLI: discover-courts, refresh-court-details, geocode-courts, …
│       └── lib/             # HTTP, статистика, отчёт, --fill-images для discovery
├── frontend-next/           # Next.js 14 (публичный сайт + админка)
├── nginx/                   # конфиг nginx
├── scripts/                 # cron-news.sh и служебные скрипты
└── docker-compose.prod.yml  # единственный compose-файл (backend + frontend; nginx — хостовый)
```

## Быстрый старт

### Локальная разработка

```bash
# Backend (http://localhost:3001)
cd backend
npm install
npx prisma db push          # создать SQLite-БД
npm run seed                # демо-данные (опционально)
npm run dev

# Frontend (http://localhost:3000)
cd frontend-next
npm install --legacy-peer-deps
NEXT_PUBLIC_API_URL=http://localhost:3001 npm run dev
```

### Docker (продакшен-окружение)

```bash
# секреты — в корневом .env (см. .env.example): JWT_SECRET, DEEPSEEK_API_KEY и т.д.
docker compose -f docker-compose.prod.yml up -d --build
```

nginx слушает 80/443, TLS — Let's Encrypt (`/etc/letsencrypt`). Детали деплоя — в [backend/README.md](backend/README.md) и [frontend-next/README.md](frontend-next/README.md).

### Продакшен на Timeweb (89.223.122.221)

- **Хост**: `scripts/setup-host.sh` — swap 4G, docker + compose v2, systemd drop-in
  (`ExecStartPost=chmod o+x /var/lib/docker`) чтобы системный nginx (www-data) мог
  отдавать `/images/*` напрямую из docker-volume.
- **Код**: clone в `/opt/padel-russia`, секреты в корневом `.env` (по `.env.example`).
  Хост-порты задаются в `.env`: `FRONTEND_HOST_PORT=3100`, `BACKEND_HOST_PORT=3101` —
  `127.0.0.1:3000` на этом хосте занят соседним next-server.
- **nginx**: шаблон [`nginx/timeweb.conf`](nginx/timeweb.conf) копируется в
  `/etc/nginx/conf.d/padel-russia.conf`; listen — на IP хоста, `server_name` без IP
  (чтобы не перехватывать трафик соседних сайтов VestaCP), перед каждой перезагрузкой — `nginx -t`.
  TLS: `certbot certonly --webroot -w /var/lib/padel-russia-acme -d padel-russia.online`,
  автопродление — `certbot.timer`.
- **БД**: `docker compose -f docker-compose.prod.yml exec backend npx prisma db push`.
- **Данные**: наполнение — `discover-courts.ts --apply` (каталог) и `scripts/cron-news.sh`
  (новости, cron `0 */4 * * *`), перевод публикует статьи автоматически после валидного
  `DEEPSEEK_API_KEY`.
- **Аккаунт**: `POST /auth/register` (учётки роль-системы нет); креды для админки —
  `/root/padel-admin-credentials.txt` на сервере (mode 600).
- **Живучесть**: `scripts/watchdog.sh` (cron `/etc/cron.d/padel-watchdog`, раз в минуту)
  поднимает только контейнеры `padel-russia`, если они остановлены. Нужен потому, что
  24.12.2026 хост (4 ГБ RAM, соседние проекты) поймал OOM → упал dockerd, и Docker не
  применил `restart: unless-stopped` к контейнерам, завершившимся при мёртвом демоне.
  В compose заданы `mem_limit` (backend 512m, frontend 768m) и ротация логов
  (`json-file`, 10m × 3), чтобы при утечке памяти страдал только наш контейнер.
- **Проверка страниц**: `scripts/health-check.sh` (cron `/etc/cron.d/padel-health`,
  раз в 10 минут) дёргает 9 ключевых URL и пишет в `/var/log/padel-health.log`
  только сбои и возврат к норме. Нужна, потому что 28.12.2026 сайт отвечал
  пользователю, а краулеры получали 404/429 — узнали об этом из SEO-отчёта.

## Тесты

```bash
# Backend — Jest (бизнес-логика: discovery, геокодинг, парсеры, перевод, auth)
cd backend && npm test

# Frontend — Vitest (формы админки, sitemap, падежи городов, markdown статей)
cd frontend-next && npx vitest run
```

## SEO-архитектура

| Что | Где | Зачем |
|---|---|---|
| Посадочные городов | `frontend-next/app/padel-korty/[city]` | 79 городов, H1 «Падел-корты в Москве», интро из данных, `ItemList` + `CollectionPage` |
| Хаб городов | `frontend-next/app/padel-korty` | ссылочная структура, «город → клубы» |
| Слаги городов | `backend/src/modules/cities/city-slug.ts` | единственный источник транслита (`Санкт-Петербург → sankt-peterburg`) |
| Агрегаты | `GET /cities` | количество клубов, диапазон цен, `indexable` (1 клуб → `noindex`) |
| Редиректы | `app/courts/page.tsx` | `/courts?city=Москва` → 308 `/padel-korty/moskva` |
| Устаревшие слаги | `backend/src/modules/courts/slug-match.ts` | старые адреса клубов (`buenos-padel`) → 301 на актуальный слаг, если совпадение однозначное |
| Падежи | `frontend-next/src/lib/city-cases.ts` | «в Волгограде», а не «в Волгоград» |
| Markdown статей | `frontend-next/src/lib/markdown.ts` | `##`, `**` и списки рендерятся в h2/p/ul, а не выводятся текстом |
| Честные коды ответа | `frontend-next/src/lib/api.ts`, `app/error.tsx` | `notFound()` — только при 404 от бэкенда; 429/5xx → 3 попытки на SSR, затем 500 — краулер не выбрасывает живую страницу из индекса |
| Лимиты API | `backend/src/middleware/rate-limit.ts` | SSR-запросы из Docker-сети не лимитируются; читающие — 600/5 мин на IP, мутации — 60/15 мин (`RATE_LIMIT_READ_MAX` / `RATE_LIMIT_WRITE_MAX`) |
| robots.txt | `nginx/robots.txt` (статика) + `app/robots.ts` | 502 на robots.txt останавливает обход; `Clean-param` гасит utm/yclid |
| sitemap.xml | `nginx/timeweb.conf` | `proxy_cache` 30 мин + `proxy_cache_use_stale` — перезапуск фронтенда не ломает обход |
| Страница 5xx | `nginx/maintenance.html` | статичная заглушка с `Retry-After`, код ответа остаётся 5xx |

Состояние проверяется в Яндекс.Вебмастере и Google Search Console; коды подтверждения
прав задаются через `NEXT_PUBLIC_YANDEX_VERIFICATION` / `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`.

## Данные и ручные задачи

```bash
cd backend
npm run discover:courts              # dry-run: поиск новых клубов (отчёт в консоль)
npm run discover:courts -- --apply   # записать найденное в каталог
npm run refresh:details              # dry-run: дозаполнить адреса/телефоны/часы клубов
npm run refresh:details -- --apply   # записать (только пустые и заглушки)
npm run fill:prices                  # dry-run: цены аренды через веб-поиск (Perplexity+DeepSeek)
npm run fill:prices -- --apply       # записать цены с источником в pricesSource
npm run geocode:courts -- --apply    # догеокодить корты без координат
npm run scrape:news                  # вручную запарсить новости
npm run translate:news               # вручную перевести не переведённые статьи
npm run normalize:cities             # dry-run: починить названия городов («Tюмень» → «Тюмень»)
npm run normalize:cities -- --apply  # записать исправления
```

Новости по расписанию: cron на сервере (`0 */4 * * *`) вызывает `scripts/cron-news.sh` → парсинг RSS → перевод через DeepSeek → публикация.

## Известные ограничения

- Для перевода новостей нужен пополненный баланс `DEEPSEEK_API_KEY`: при HTTP 402 статьи остаются скрытыми (`published=false`) до успешного перевода — это сделано намеренно, чтобы не публиковать оригиналы на иностранном языке на русскоязычном сайте.
- Два jest-сьюта (`courts`, `reviews`) падают без живой БД/окружения — известная проблема окружения, не регрессия.
- SQLite выбран осознанно: проект однопользовательский по записи (админка), нагрузка — чтение.
- Цены аренды ищутся в вебе (`npm run fill:prices`): покрытие зависит от того, публикует ли клуб прайс — часть клубов остаётся с «Цена по запросу». Каждая заполненная цена имеет `pricesSource` (URL) и `pricesUpdatedAt`; баланс `PERPLEXITY_API_KEY`/`DEEPSEEK_API_KEY` проверяется по HTTP 402 (скрипт останавливается с человекочитаемым сообщением).
