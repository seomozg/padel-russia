// Дозаполнение деталей уже добавленных клубов PadelMesh (адрес, телефон,
// часы работы, удобства, описание) со страницы клуба каталога.
//
// Зачем: каталог переехал с padelmesh.com на padelmesh.ru, карточки клубов на
// старом домене отдавали 404 → 173 клуба получили заглушку «<город>, адрес не
// указан». Скрипт переписывает домен на актуальный, забирает JSON-LD и
// заполняет только пустые/заглушечные поля (реальные данные не перетираются).
//
// Запуск в backend-контейнере:
//   npx ts-node scripts/refresh-court-details.ts                 # dry-run
//   npx ts-node scripts/refresh-court-details.ts --apply         # записать
//   npx ts-node scripts/refresh-court-details.ts --all --apply   # все padelmesh-клубы
//   npx ts-node scripts/refresh-court-details.ts --city=Москва --limit=5
import 'dotenv/config';
import { prisma } from '../src/config/database';
import {
  buildDetailsUpdate,
  isPlaceholderAddress,
  normalizePadelmeshUrl,
  parsePadelmeshClub,
} from '../src/modules/courts/court-discovery';
import { SITE_DELAY_MS, httpGet, sleep } from './lib/http';

const APPLY = process.argv.includes('--apply');
const ALL = process.argv.includes('--all');
const LIMIT = parseInt(getArg('--limit') || '0', 10) || 0;
const CITY_FILTER = (getArg('--city') || '').trim();
const DELAY_MS = parseInt(getArg('--sleep') || String(SITE_DELAY_MS), 10) || SITE_DELAY_MS;

function getArg(name: string): string | null {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
  }
  return null;
}

async function main() {
  console.log(
    `\n🏟️  Детали клубов PadelMesh (${APPLY ? 'APPLY' : 'DRY-RUN, без записи'})${
      ALL ? ' | все записи' : ' | только адрес-заглушка'
    }${CITY_FILTER ? ` | город: ${CITY_FILTER}` : ''}${LIMIT ? ` | limit: ${LIMIT}` : ''}\n`
  );

  const rows = await prisma.court.findMany({
    where: {
      source: 'padelmesh',
      ...(CITY_FILTER ? { city: CITY_FILTER } : {}),
    },
    select: {
      slug: true,
      name: true,
      city: true,
      address: true,
      phone: true,
      workingHours: true,
      description: true,
      amenities: true,
      sourceUrl: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  // По умолчанию берём только записи с заглушкой вместо адреса (--all — все)
  const targets = (ALL ? rows : rows.filter((row) => isPlaceholderAddress(row.address))).slice(
    0,
    LIMIT > 0 ? LIMIT : undefined
  );

  console.log(`Клубов PadelMesh в каталоге: ${rows.length}, в обработке: ${targets.length}\n`);

  let updated = 0;
  let unchanged = 0;
  let noDetails = 0;
  const failed: string[] = [];
  const changes: string[] = [];

  for (let i = 0; i < targets.length; i++) {
    const row = targets[i];
    const prefix = `[${i + 1}/${targets.length}] ${row.name} (${row.city})`;

    const url = normalizePadelmeshUrl(row.sourceUrl);
    if (!url) {
      failed.push(`${row.slug}: нет корректного sourceUrl (${row.sourceUrl || 'null'})`);
      console.log(`  ⚠️ ${prefix}: нет sourceUrl`);
      continue;
    }

    const html = await httpGet(url);
    await sleep(DELAY_MS);
    if (!html) {
      failed.push(`${row.slug}: страница не открылась (${url})`);
      console.log(`  ❌ ${prefix}: страница не открылась`);
      continue;
    }

    const details = parsePadelmeshClub(html);
    if (!details) {
      noDetails++;
      failed.push(`${row.slug}: нет JSON-LD на ${url}`);
      console.log(`  ⏭️  ${prefix}: нет JSON-LD`);
      continue;
    }

    const update = buildDetailsUpdate(row, details);
    // Источник записи приводим к актуальному домену, даже если детали уже есть
    const data: Record<string, unknown> = { ...update };
    if (url !== row.sourceUrl) data.sourceUrl = url;

    if (Object.keys(data).length === 0) {
      unchanged++;
      console.log(`  ⏭️  ${prefix}: уже заполнено`);
      continue;
    }

    const summary = Object.keys(data).join(', ');
    console.log(`  ✅ ${prefix}: ${update.address || row.address} — ${summary}`);
    changes.push(`${row.slug}: ${summary}${update.address ? ` → ${update.address}` : ''}`);

    if (APPLY) {
      await prisma.court.update({ where: { slug: row.slug }, data: data as any });
    }
    updated++;
  }

  console.log('\n' + '='.repeat(60));
  console.log(`📊 ИТОГИ (${APPLY ? 'записано в БД' : 'dry-run, БД не изменялась'}):`);
  console.log(`  Обновлено/к обновлению: ${updated}`);
  console.log(`  Без изменений: ${unchanged}`);
  console.log(`  Нет JSON-LD: ${noDetails}`);
  console.log(`  Ошибок: ${failed.length}`);
  if (changes.length > 0) {
    console.log('\n  Изменения:');
    for (const line of changes.slice(0, 30)) console.log(`   • ${line}`);
    if (changes.length > 30) console.log(`   … ещё ${changes.length - 30}`);
  }
  if (failed.length > 0) {
    console.log('\n  Проблемные записи:');
    for (const line of failed.slice(0, 30)) console.log(`   • ${line}`);
    if (failed.length > 30) console.log(`   … ещё ${failed.length - 30}`);
  }
  console.log('='.repeat(60));

  if (!APPLY && updated > 0) {
    console.log('\nDRY-RUN: ничего не записано. Запустите с --apply для обновления каталога.');
  }
}

main()
  .then(() => {
    console.log('\n✅ Готово!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Ошибка обновления деталей:', error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
