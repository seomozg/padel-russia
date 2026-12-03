# PadelRussia Backend API

Модульный бэкенд для сайта про падел теннис в России, разработанный с использованием TDD подхода.

## 🚀 Быстрый старт

### Установка зависимостей
```bash
npm install
```

### Настройка переменных окружения
Создайте файл `.env` на основе `.env.example`:

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET=your-secret-key-here
DEEPSEEK_API_KEY=your-deepseek-api-key
GOOGLE_PLACES_API_KEY=your-google-places-api-key
YANDEX_MAPS_API_KEY=your-yandex-maps-api-key

# Redis (опционально для кэширования)
REDIS_ENABLED=false
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0
```

### Запуск сервера
```bash
npm run dev
```

Сервер будет доступен на `http://localhost:3001`

## 📋 API Документация

### Базовый URL
```
http://localhost:3001/api/v1
```

### Аутентификация
API использует JWT токены для аутентификации. Получите токен через `/auth/login` и передавайте в заголовке:
```
Authorization: Bearer <your-jwt-token>
```

---

## 🏓 Корты (Courts)

### Получить список кортов
```http
GET /courts
```

**Query параметры:**
- `city` - фильтр по городу
- `type` - тип корта (indoor/outdoor/mixed)
- `search` - поиск по названию, городу или адресу
- `sort` - сортировка (rating, price_asc, price_desc, reviews)

**Пример ответа:**
```json
[
  {
    "id": 1,
    "slug": "padel-club-moscow",
    "name": "Padel Club Moscow",
    "city": "Москва",
    "address": "ул. Ленина, 10",
    "coordinates": [55.7558, 37.6176],
    "type": "indoor",
    "amenities": ["парковка", "раздевалки", "прокат ракеток"],
    "phone": "+7 (495) 123-45-67",
    "workingHours": "9:00-22:00",
    "description": "Современный падел клуб в центре Москвы",
    "prices": [],
    "rating": 4.5,
    "reviewCount": 25,
    "likes": 15,
    "courtsCount": 4,
    "tags": ["центр", "профи"],
    "source": "demo-data",
    "sourceUrl": null,
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
]
```

### Получить детали корта
```http
GET /courts/:slug
```

**Пример ответа:**
```json
{
  "id": 1,
  "slug": "padel-club-moscow",
  "name": "Padel Club Moscow",
  "city": "Москва",
  "address": "ул. Ленина, 10",
  "coordinates": [55.7558, 37.6176],
  "type": "indoor",
  "amenities": ["парковка", "раздевалки", "прокат ракеток"],
  "phone": "+7 (495) 123-45-67",
  "workingHours": "9:00-22:00",
  "description": "Современный падел клуб в центре Москвы",
  "prices": [],
  "rating": 4.5,
  "reviewCount": 25,
  "likes": 15,
  "courtsCount": 4,
  "tags": ["центр", "профи"],
  "source": "demo-data",
  "sourceUrl": null,
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z",
  "reviews": [
    {
      "id": 1,
      "rating": 5,
      "comment": "Отличный клуб!",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "user": {
        "id": 1,
        "name": "Иван Петров",
        "avatar": null
      }
    }
  ]
}
```

### Получить отзывы корта
```http
GET /courts/:courtId/reviews
```

---

## 🏙️ Города (Cities)

Агрегаты по городам для посадочных страниц `/padel-korty/<slug>` и sitemap.
Отдаётся лёгкий список вместо 223 полных карточек клубов.

```http
GET /cities
```

**Пример ответа:**
```json
[
  {
    "city": "Москва",
    "slug": "moskva",
    "count": 45,
    "minPrice": 1000,
    "maxPrice": 6000,
    "types": ["indoor", "outdoor", "mixed"],
    "updatedAt": "2026-07-16T06:44:15.151Z",
    "indexable": true
  }
]
```

- `slug` — транслит для URL (`Санкт-Петербург → sankt-peterburg`), см. `src/modules/cities/city-slug.ts`
- названия городов нормализуются: «Tюмень» → «Тюмень», «Ви́дное» → «Видное» (`city-name.ts`)
- `indexable: false` — в городе один клуб, страница отдаётся с `noindex` и не попадает в sitemap
- починить названия городов в БД: `npm run normalize:cities -- --apply`

## 📰 Новости (Articles)

### Получить список новостей
```http
GET /articles
```

**Query параметры:**
- `category` - категория новостей
- `limit` - количество новостей (по умолчанию 10, листинг запрашивает 1000)
- `offset` - смещение для пагинации
- `fields=list` - только поля карточки (без `content`): 161 статья весит ~40 КБ вместо ~500 КБ

**Пример ответа:**
```json
[
  {
    "id": 1,
    "slug": "turnir-v-moskve-2024",
    "title": "Крупный турнир по падел в Москве",
    "excerpt": "В Москве прошел крупнейший турнир года...",
    "content": "Полный текст новости...",
    "category": "Турниры",
    "readTime": 5,
    "author": "Редакция PadelRussia",
    "published": true,
    "image": "https://example.com/image.jpg",
    "sourceUrl": "https://original-source.com/news",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
]
```

### Получить новость по slug
```http
GET /articles/:slug
```

---

## 👤 Пользователи (Users)

### Регистрация
```http
POST /auth/register
```

**Тело запроса:**
```json
{
  "name": "Иван Петров",
  "email": "ivan@example.com",
  "password": "password123"
}
```

### Авторизация
```http
POST /auth/login
```

**Тело запроса:**
```json
{
  "email": "ivan@example.com",
  "password": "password123"
}
```

**Пример ответа:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "name": "Иван Петров",
    "email": "ivan@example.com",
    "avatar": null
  }
}
```

---

## ⭐ Отзывы (Reviews)

### Создать отзыв
```http
POST /reviews
```

**Тело запроса:**
```json
{
  "courtId": 1,
  "rating": 5,
  "comment": "Отличный клуб!"
}
```

### Получить отзывы пользователя
```http
GET /reviews/user/:userId
```

### Поставить/убрать лайк с отзыва
```http
POST /reviews/:reviewId/like
```

---

## 🗺️ Карты (Maps)

### Получить маршрут до корта
```http
GET /maps/directions
```

**Query параметры:**
- `origin` - координаты отправной точки (lat,lng)
- `destination` - координаты корта (lat,lng)
- `mode` - тип транспорта (driving, walking, transit)

---

## 🤖 Сборщик данных (Data Collector)

### Запустить сбор новостей вручную
```http
POST /data-collector/news/collect
```

### Запустить сбор кортов вручную
```http
POST /data-collector/courts/collect
```

### RSS-источники новостей (`npm run scrape:news`)
Активные ленты заданы в `src/modules/scraper/news-scraper.ts` (`RSS_FEEDS`):
- `https://padelmagazine.fr/feed/` — Новости
- `https://www.thepadelpaper.com/feed/` — Турниры
- `https://padelalto.com/feed/` — Новости

Мёртвые источники удалены (проверено 29.09.2026): **World Padel Tour** (feed отдаёт 404 + сломанный TLS-сертификат), **Padel Intelligent** (403 от Cloudflare).

- Разбор ленты — чистая функция `parseRssItems()`, покрыта unit-тестом: `npx jest src/modules/scraper/news-scraper.test.ts`
- Для перевода нужен `DEEPSEEK_API_KEY` — cron берёт его из корневого `.env` (см. `scripts/cron-news.sh`), ключей в git больше нет. Ручной запуск перевода: `npm run translate:news`
- Изображение по умолчанию: `/images/news/placeholder.svg`

### Автоматика новостей (cron на сервере)
```
0 */4 * * * flock -n /tmp/padel-news.lock bash /opt/padel-russia/scripts/cron-news.sh >> /var/log/padel-cron.log 2>&1
```
- Каждые 4 часа: парсинг RSS → создание статей → перевод новых через DeepSeek (при создании) + сводный `translate-articles.ts` для всего, что осталось на оригинальном языке (идемпотентен, пропускает уже русские);
- Дедуп при парсинге — по `sourceUrl` (повторные запуски дубликатов не создают);
- `flock -n` не даёт запускам накладываться; лог — `/var/log/padel-cron.log`;
- Ручной запуск: `bash scripts/cron-news.sh` из корня репозитория (на Timeweb — `/opt/padel-russia`).
- **Если баланс DeepSeek исчерпан (HTTP 402)** — в логе появится баланс DeepSeek исчерпан (402), а такие статьи **скрываются с сайта** (published=false) до успешного перевода: на русскоязычном сайте не показываются оригиналы на иностранном языке. Пополните баланс DEEPSEEK_API_KEY — после следующего запуска cron (≤4 ч) статьи будут переведены и автоматически опубликованы. Ошибки перевода логируются человекочитаемо (402 — баланс, 401 — невалидный ключ); повторы делаются только при сетевых ошибках и 429/5xx.

### Поиск новых кортов (`npm run discover:courts`)
Без API-ключей, три безключевых источника:
- **PadelMesh** (`padelmesh.ru`, ~180 клубов) — координаты/часы/тип/фото из листинга, адрес/телефон/описание/удобства из JSON-LD страницы клуба;
  ⚠️ 02.12.2026 каталог переехал с `padelmesh.com`: старый домен отдаёт 301 только на часть страниц, карточки клубов — 404.
  Все URL приводятся к `padelmesh.ru` через `normalizePadelmeshUrl` (в т.ч. уже лежащие в БД);
- **МячМяч** (`padel.myachmyach.ru`, sitemap городов) — JSON-LD клуба, координаты через Nominatim;
- **Федерация падела** (`federationpadel.ru/addresses`) — адрес/телефон/описание, координаты через Nominatim.

```bash
npm run discover:courts                          # dry-run: отчёт, ничего не пишет
npm run discover:courts -- --apply               # добавить найденные клубы
npm run discover:courts -- --fill-images         # дозаполнить фото у кортов-заглушек
npm run discover:courts -- --sources=padelmesh   # только один источник
npm run discover:courts -- --city=Москва         # фильтр по городу
npm run discover:courts -- --limit=5             # отладочный прогон
```

Фото: PadelMesh — фото из листинга (относительные URL резолвятся, собственные заглушки
`club-placeholder` отбрасываются, fallback — логотип `data-pin-image`); МячМяч — логотип
с городской карточки (`img.club-logo`). Режим `--fill-images` проходит по кортам с
заглушкой и качает картинки пачкой из листингов, не трогая остальной пайплайн.

Дедупликация против каталога (3 уровня): `sourceUrl` → нормализованное `название+город` → координаты ближе 200 м (haversine). Цены при добавлении не выдумываются (`prices=[]`, в карточке — «Цена по запросу») — их заполняет отдельный пайплайн `npm run fill:prices` (см. ниже) с проверяемым источником. Фото скачиваются в volume `/images/courts`. Логика парсинга/дедупа покрыта тестами: `npx jest src/modules/courts/court-discovery.test.ts`.

Структура кода: парсеры источников, нормализация и дедуп разнесены по модулям `src/modules/courts/discovery/*` (единая точка входа — баррель `court-discovery.ts`); CLI-конвейер — `scripts/discover-courts.ts`, вспомогательные вещи (HTTP, статистика, отчёт, `--fill-images`) — `scripts/lib/*`.

### Дозаполнение деталей клубов (`npm run refresh:details`)
Бэкфилл адреса/телефона/часов/удобств/описания у уже добавленных клубов PadelMesh
со страницы клуба каталога (JSON-LD). Нужен после переезда каталога на новый домен:
у 173 клубов в БД стояла заглушка «`<город>, адрес не указан`», потому что карточки
старого домена отдавали 404.

```bash
npm run refresh:details                          # dry-run: что будет обновлено
npm run refresh:details -- --apply               # записать (только пустые/заглушки)
npm run refresh:details -- --all --apply         # все padelmesh-клубы (не только заглушки)
npm run refresh:details -- --city=Москва --limit=5
```

Правило: пустое/заглушечное поле заполняется, реальные данные каталога не перетираются
(адрес сравнивается с `ADDRESS_PLACEHOLDER`, описание — с шаблоном
`Падел-клуб «X» в городе Y.`). Заодно `sourceUrl` приводится к актуальному домену.
Логика — чистая функция `buildDetailsUpdate` в `src/modules/courts/discovery/details.ts`,
покрыта тестами `npx jest src/modules/courts/court-details.test.ts`.

### Цены аренды (`npm run fill:prices`)
Заполняет `Court.prices` (`[{ time, weekday, weekend }]`, ₽/час) автоматикой с **проверяемым источником**.

Почему две ступени: у API DeepSeek **нет веб-поиска** (он есть только в веб-чате), поэтому
вопрос «сколько стоит аренда в клубе X» через API даёт выдуманные цифры. Схема:

1. **Perplexity `sonar`** — retrieval: находит страницы с ценами клуба, возвращает текст,
   `citations` и сниппеты `search_results`;
2. **DeepSeek `deepseek-chat`** (`response_format: json_object`) — extraction: достаёт цены
   **только** из найденного текста (правила: не додумывать, не пересчитывать, не заполнять
   слот, если цены выходных в источнике нет);
3. **`pricing-utils`** — валидация: диапазон 300…30 000 ₽/час, целые рубли, дедуп слотов,
   `mergePrices` не перетирает уже заполненные цены без `--force`.

```bash
npm run fill:prices                                   # dry-run по клубам без цен
npm run fill:prices -- --apply                        # записать
npm run fill:prices -- --limit=5 --city=Москва        # отладочный прогон
npm run fill:prices -- --all --max-age-days=90 --apply # обновить устаревшие цены
npm run fill:prices -- --force --apply                # перезаписать любые цены
```

Флаги: `--apply`, `--limit=N`, `--city=`, `--force`, `--all`, `--max-age-days=N`,
`--min-confidence=low|medium|high` (по умолчанию `medium`: всё, что ниже, попадает
в список «на ручную проверку»), `--concurrency=N` (сколько клубов обрабатывать
одновременно, по умолчанию 3 — латентность API ~5-10 с на клуб),
`--max-requests=N` (защита от перерасхода, по умолчанию 250),
`--sleep=мс` (пауза между клубами).

Что пишется в БД: `prices`, `pricesSource` (URL источника), `pricesUpdatedAt` (дата проверки).
Стоимость: ~1 запрос к Perplexity + 1 к DeepSeek на клуб (≈ $5/1000 запросов Perplexity →
порядка $1.5 на 223 клуба). При 402 (нет баланса) или 401 (невалидный ключ) скрипт
останавливается с человекочитаемым сообщением и не пишет мусор.
Логика разбора/валидации — `src/modules/courts/pricing-utils.ts`,
тесты: `npx jest src/modules/courts/pricing-utils.test.ts`.

Если нужен автоматический освежающий прогон, добавляется одной строкой в crontab сервера
(раз в месяц, только цены старше 60 дней):

```bash
0 5 1 * * cd /opt/padel-russia && docker exec padel-russia-backend-1 \
  npx ts-node scripts/fill-prices.ts --all --max-age-days=60 --apply \
  >> /var/log/padel-prices.log 2>&1
```

### Геокодинг кортов (`npm run geocode:courts`)
```bash
npm run geocode:courts             # dry-run: отчёт без записи
npm run geocode:courts -- --apply  # запись координат в БД
```
Источник — Nominatim/OpenStreetMap (1 запрос/сек). Обновляются корты с фиктивным центром Москвы
`55.751244, 37.618423`; результат сверяется с городом корта (`cityMatches`), иначе — skip.
Логика покрыта тестом: `npx jest src/modules/courts/geocode-utils.test.ts`.

### Получить статус последнего запуска
```http
GET /data-collector/status
```

**Пример ответа:**
```json
{
  "news": {
    "lastRun": "2024-01-01T12:00:00.000Z",
    "success": true,
    "collected": 15
  },
  "courts": {
    "lastRun": "2024-01-01T02:00:00.000Z",
    "success": true,
    "collected": 25
  }
}
```

### Обновить конфигурацию сборщика
```http
PUT /data-collector/config
```

**Тело запроса:**
```json
{
  "enabled": true,
  "schedule": {
    "courts": "0 2 * * *",
    "news": "0 */4 * * *"
  },
  "sources": {
    "courts": ["demo-data", "google-places"],
    "news": ["rss-feeds"]
  },
  "limits": {
    "maxCourtsPerRun": 50,
    "maxNewsPerRun": 20,
    "maxRetries": 3
  }
}
```

---

## 🛠️ Система кэширования

API поддерживает Redis кэширование для улучшения производительности. Кэширование включено для GET запросов на 10 минут по умолчанию.

### Управление кэшем

#### Очистить весь кэш
```http
POST /cache/clear
```

#### Получить статистику кэша
```http
GET /cache/stats
```

**Пример ответа:**
```json
{
  "totalKeys": 45,
  "memory": {
    "used": "2048000",
    "peak": "4096000",
    "rss": "8192000"
  },
  "uptime": "3600"
}
```

---

## 🧪 Тестирование

### Запуск всех тестов
```bash
npm test
```

### Запуск тестов с покрытием
```bash
npm run test:coverage
```

### Запуск конкретного теста
```bash
npm test -- --testNamePattern="Courts API"
```

---

## 📊 Мониторинг

### Проверка здоровья системы
```http
GET /health
```

**Пример ответа:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T12:00:00.000Z",
  "services": {
    "database": "ok",
    "redis": "disabled",
    "externalAPIs": "ok"
  }
}
```

---

## 🔧 Скрипты для разработки

### Применить схему Prisma к БД
```bash
npx prisma db push
```

### Заполнение демо-данными
```bash
npm run seed
```

### Генерация типов Prisma
```bash
npx prisma generate
```

### Миграции базы данных
```bash
npx prisma migrate dev
```

---

## 🏗️ Архитектура

Проект построен по модульной архитектуре:

```
src/
├── modules/           # Основные модули
│   ├── auth/         # Аутентификация и авторизация
│   ├── courts/       # Управление кортами
│   ├── articles/     # Новости и статьи
│   ├── reviews/      # Отзывы и рейтинги
│   ├── maps/         # Интеграция с картами
│   └── data-collector/ # Сборщик данных
├── middleware/       # Промежуточное ПО
├── config/          # Конфигурация
├── utils/           # Утилиты
└── tests/           # Тесты
```

### Ключевые особенности:

- **TDD подход**: Все компоненты разработаны через тестирование
- **Модульность**: Каждый функционал в отдельном модуле
- **Кэширование**: Redis для улучшения производительности
- **Автоматический сбор данных**: RSS feeds, Google Places, веб-скрапинг
- **Многоязычность**: Автоматический перевод новостей
- **JWT аутентификация**: Безопасная авторизация пользователей
- **CORS поддержка**: Интеграция с React фронтендом

---

## 📝 Лицензия

MIT License