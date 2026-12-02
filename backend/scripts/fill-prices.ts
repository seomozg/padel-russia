// Заполнение цен аренды кортов автоматикой с проверяемым источником.
//
// Схема: Perplexity sonar ищет страницы с ценами клуба → DeepSeek извлекает
// цифры ТОЛЬКО из найденного текста → pricing-utils валидирует и нормализует.
// У API DeepSeek нет веб-поиска (только в чате), поэтому «спросить напрямую»
// означало бы писать в БД выдуманные цены.
//
// Запуск в backend-контейнере:
//   npx ts-node scripts/fill-prices.ts                            # dry-run, клубы без цен
//   npx ts-node scripts/fill-prices.ts --apply
//   npx ts-node scripts/fill-prices.ts --limit=5 --city=Москва
//   npx ts-node scripts/fill-prices.ts --all --max-age-days=90 --apply   # обновить устаревшие
import 'dotenv/config';
import { prisma } from '../src/config/database';
import {
  buildPriceSearchQuery,
  describePrices,
  hasPrices,
  hasSuspiciousNotes,
  meetsConfidence,
  mergePrices,
  parsePriceResponse,
  PriceConfidence,
} from '../src/modules/courts/pricing-utils';
import { sleep } from './lib/http';
import {
  extractPricesWithDeepSeek,
  fetchGroundedPriceText,
  hasDeepSeekKey,
  hasPerplexityKey,
} from './lib/price-search';

const APPLY = process.argv.includes('--apply');
const ALL = process.argv.includes('--all');
const FORCE = process.argv.includes('--force');
/** Очистить цены у выбранных клубов (обслуживание: перед чистым прогоном). */
const RESET = process.argv.includes('--reset');
const LIMIT = parseInt(getArg('--limit') || '0', 10) || 0;
const CITY_FILTER = (getArg('--city') || '').trim();
const MAX_AGE_DAYS = parseInt(getArg('--max-age-days') || '0', 10) || 0;
const MAX_REQUESTS = parseInt(getArg('--max-requests') || '250', 10) || 250;
/** Сколько клубов обрабатывать одновременно (по умолчанию 3: API держат латентность). */
const CONCURRENCY = Math.max(1, parseInt(getArg('--concurrency') || '3', 10) || 3);
const DELAY_MS = parseInt(getArg('--sleep') || '1500', 10);
const MIN_CONFIDENCE = (getArg('--min-confidence') || 'medium') as PriceConfidence;

function getArg(name: string): string | null {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
  }
  return null;
}

interface CourtRow {
  slug: string;
  name: string;
  city: string;
  address: string;
  prices: unknown;
  pricesUpdatedAt: Date | null;
  sourceUrl: string | null;
  pricesSource: string | null;
}

function isStale(row: CourtRow): boolean {
  if (MAX_AGE_DAYS <= 0) return false;
  if (!row.pricesUpdatedAt) return true;
  const ageMs = Date.now() - row.pricesUpdatedAt.getTime();
  return ageMs > MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

/** Клуб под обработку: пустые цены, либо (--all) устаревшие, либо --force. */
function shouldProcess(row: CourtRow): boolean {
  if (!hasPrices(row.prices)) return true;
  if (FORCE) return true;
  if (!ALL) return false;
  return MAX_AGE_DAYS > 0 ? isStale(row) : true;
}


async function main() {
  if (!hasDeepSeekKey()) {
    console.error('❌ DEEPSEEK_API_KEY не задан — извлекать цены нечем.');
    process.exit(1);
  }
  if (!hasPerplexityKey()) {
    console.log('⚠️ PERPLEXITY_API_KEY не задан — работаем только по страницам клубов (sourceUrl).');
  }

  console.log(
    `\n💰 Цены клубов (${APPLY ? 'APPLY' : 'DRY-RUN, без записи'})` +
      `${CITY_FILTER ? ` | город: ${CITY_FILTER}` : ''}${LIMIT ? ` | limit: ${LIMIT}` : ''}` +
      `${FORCE ? ' | force: перезапись' : ''}${ALL ? ' | все клубы' : ''}` +
      `${MAX_AGE_DAYS ? ` | старше ${MAX_AGE_DAYS} дн.` : ''}` +
      ` | min-confidence: ${MIN_CONFIDENCE}\n`
  );

  const rows = (await prisma.court.findMany({
    where: CITY_FILTER ? { city: CITY_FILTER } : {},
    select: {
      slug: true,
      name: true,
      city: true,
      address: true,
      prices: true,
      pricesUpdatedAt: true,
      sourceUrl: true,
      pricesSource: true,
    },
    orderBy: { createdAt: 'asc' },
  })) as CourtRow[];

  const targets = rows.filter(shouldProcess).slice(0, LIMIT > 0 ? LIMIT : undefined);

  console.log(`Клубов в выборке: ${rows.length}, в обработке: ${targets.length}\n`);

  if (RESET) {
    if (!APPLY) {
      console.log(`DRY-RUN (--reset): будет очищено клубов: ${targets.length}. Добавьте --apply.`);
      return;
    }
    for (const row of targets) {
      await prisma.court.update({
        where: { slug: row.slug },
        data: { prices: [], pricesSource: null, pricesNotes: null, pricesUpdatedAt: null },
      });
    }
    console.log(`🧹 Цены очищены у ${targets.length} клубов. Запустите без --reset для повторного заполнения.`);
    return;
  }

  let filled = 0;
  let skippedExisting = 0;
  let notFound = 0;
  let lowConfidence = 0;
  let errors = 0;
  let requests = 0;
  const review: string[] = [];

  // Один клуб: веб-поиск → извлечение → валидация → запись в БД.
  const processCourt = async (row: CourtRow, prefix: string): Promise<void> => {
    let grounded: Awaited<ReturnType<typeof fetchGroundedPriceText>> = null;
    try {
      grounded = await fetchGroundedPriceText(buildPriceSearchQuery(row), row.sourceUrl);
      requests++;
    } catch (error: any) {
      errors++;
      review.push(`${row.slug}: ${error.message}`);
      console.log(`  ❌ ${prefix}: ${error.message}`);
      await sleep(DELAY_MS);
      return;
    }

    if (!grounded) {
      errors++;
      console.log(`  ⏭️  ${prefix}: не удалось получить источник цен`);
      await sleep(DELAY_MS);
      return;
    }

    let content: string | null = null;
    try {
      content = await extractPricesWithDeepSeek(grounded);
      requests++;
    } catch (error: any) {
      errors++;
      review.push(`${row.slug}: ${error.message}`);
      console.log(`  ❌ ${prefix}: ${error.message}`);
      await sleep(DELAY_MS);
      return;
    }
    await sleep(DELAY_MS);

    const offer = parsePriceResponse(content);
    if (!offer) {
      errors++;
      review.push(`${row.slug}: модель вернула не-JSON`);
      console.log(`  ❌ ${prefix}: модель вернула не-JSON`);
      return;
    }

    if (!offer.found) {
      notFound++;
      console.log(`  ⏭️  ${prefix}: цен не найдено${offer.notes ? ` (${offer.notes})` : ''}`);
      return;
    }

    const sourceUrl = offer.sourceUrl || grounded.citations[0] || null;

    if (!meetsConfidence(offer.confidence, MIN_CONFIDENCE)) {
      lowConfidence++;
      review.push(
        `${row.slug}: ${describePrices(offer.prices)} (${offer.confidence}) ← ${sourceUrl || 'без источника'}`
      );
      console.log(
        `  ⚠️ ${prefix}: ${describePrices(offer.prices)} — уверенность ${offer.confidence}, на проверку`
      );
      return;
    }

    if (hasPrices(row.prices) && !FORCE) {
      skippedExisting++;
      console.log(`  ⏭️  ${prefix}: цены уже заполнены (нужен --force)`);
      return;
    }

    // Модель сама призналась, что часть цен отсутствовала и была заменена —
    // такие данные не пишем, отправляем на ручную проверку
    if (hasSuspiciousNotes(offer.notes)) {
      lowConfidence++;
      review.push(`${row.slug}: ${describePrices(offer.prices)} ← ${sourceUrl || 'без источника'} | ${offer.notes}`);
      console.log(`  ⚠️ ${prefix}: оговорка в источнике (${offer.notes}), на проверку`);
      return;
    }

    const prices = mergePrices(row.prices, offer.prices, { force: FORCE });
    if (prices.length === 0) {
      notFound++;
      console.log(`  ⏭️  ${prefix}: валидных слотов нет`);
      return;
    }

    console.log(
      `  ✅ ${prefix}: ${describePrices(prices)} — ${offer.confidence}, ${grounded.provider}, ` +
        `${sourceUrl || 'без источника'}${offer.notes ? ` | ${offer.notes}` : ''}`
    );
    for (const slot of prices) {
      console.log(`       • ${slot.time}: будни ${slot.weekday} ₽ / выходные ${slot.weekend} ₽`);
    }

    if (APPLY) {
      await prisma.court.update({
        where: { slug: row.slug },
        data: {
          prices: prices as any,
          pricesSource: sourceUrl,
          pricesNotes: offer.notes,
          pricesUpdatedAt: new Date(),
        },
      });
    }
    filled++;
  };

  // Параллельные батчи: латентность Perplexity/DeepSeek ~5-10 с на клуб,
  // поэтому последовательный проход по 223 клубам занимал бы больше часа.
  for (let i = 0; i < targets.length && requests < MAX_REQUESTS; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map((row, offset) =>
        processCourt(row, `[${i + offset + 1}/${targets.length}] ${row.name} (${row.city})`)
      )
    );
  }

  if (requests >= MAX_REQUESTS) {
    console.log(`\n⚠️ Достигнут лимит запросов (--max-requests=${MAX_REQUESTS}) — останавливаемся.`);
  }

  console.log('\n' + '='.repeat(60));
  console.log(`📊 ИТОГИ (${APPLY ? 'записано в БД' : 'dry-run, БД не изменялась'}):`);
  console.log(`  Цены заполнены/к заполнению: ${filled}`);
  console.log(`  Уже были цены: ${skippedExisting}`);
  console.log(`  Цен не найдено: ${notFound}`);
  console.log(`  Низкая уверенность (на проверку): ${lowConfidence}`);
  console.log(`  Ошибок: ${errors}`);
  console.log(`  Израсходовано запросов к API: ~${requests}`);
  if (review.length > 0) {
    console.log('\n  На ручную проверку:');
    for (const line of review.slice(0, 30)) console.log(`   • ${line}`);
    if (review.length > 30) console.log(`   … ещё ${review.length - 30}`);
  }
  console.log('='.repeat(60));

  if (!APPLY && filled > 0) {
    console.log('\nDRY-RUN: ничего не записано. Запустите с --apply для обновления каталога.');
  }
}

main()
  .then(() => {
    console.log('\n✅ Готово!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Ошибка заполнения цен:', error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
