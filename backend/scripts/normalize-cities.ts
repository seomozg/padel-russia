// Разовая починка названий городов в БД.
//
// В данных встречаются «Tюмень» (латинская T) и «Ви́дное» (комбинирующее
// ударение) — они дают города-двойники в фильтре, кривые H1 и дубли
// посадочных страниц /padel-korty/<slug>. Скрипт приводит имена к канону.
//
// Запуск в backend-контейнере:
//   npx ts-node scripts/normalize-cities.ts            # dry-run: только отчёт
//   npx ts-node scripts/normalize-cities.ts --apply    # записать изменения
import 'dotenv/config';
import { prisma } from '../src/config/database';
import { normalizeCityName } from '../src/modules/cities/city-name';

interface Change {
  from: string;
  to: string;
  count: number;
}

async function main() {
  const apply = process.argv.includes('--apply');

  const courts = await prisma.court.findMany({ select: { city: true } });
  const changes = new Map<string, Change>();

  for (const { city } of courts) {
    const normalized = normalizeCityName(city);
    if (!normalized || normalized === city) continue;

    const change = changes.get(city) ?? { from: city, to: normalized, count: 0 };
    change.count += 1;
    changes.set(city, change);
  }

  if (changes.size === 0) {
    console.log('✅ Все названия городов уже в каноническом виде');
    return;
  }

  console.log(`Найдено ${changes.size} вариантов названий (${courts.length} клубов проверено):`);
  for (const change of changes.values()) {
    console.log(`  «${change.from}» → «${change.to}» (${change.count})`);
  }

  if (!apply) {
    console.log('\nDRY-RUN: изменения не записаны. Повторите с --apply');
    return;
  }

  for (const change of changes.values()) {
    const result = await prisma.court.updateMany({
      where: { city: change.from },
      data: { city: change.to },
    });
    console.log(`  записано «${change.from}» → «${change.to}»: ${result.count}`);
  }

  const after = new Map<string, number>();
  for (const { city } of await prisma.court.findMany({ select: { city: true } })) {
    after.set(city, (after.get(city) ?? 0) + 1);
  }
  console.log(`\n✅ Готово. Уникальных городов: ${after.size}`);
}

main()
  .catch((error) => {
    console.error('❌ Ошибка:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
