#!/usr/bin/env bash
# Проверка ключевых страниц сайта (cron — раз в 10 минут).
#
# Появилась после отчёта seo-reports/2026-12-28: сайт «работал» для
# пользователя, а краулеры получали 404/429/5xx (лимит API выжигался
# обходом sitemap) — и об этом первыми узнали из отчёта, а не из мониторинга.
#
# Пишет в лог только сбои и возврат к норме, чтобы файл не пух.
set -u

SITE=${PADEL_SITE_URL:-https://padel-russia.online}
LOG=${PADEL_HEALTH_LOG:-/var/log/padel-health.log}
STATE=${PADEL_HEALTH_STATE:-/var/lib/padel-health.state}

PATHS=(
  "/"
  "/courts"
  "/padel-korty"
  "/padel-korty/moskva"
  "/news"
  "/map"
  "/sitemap.xml"
  "/robots.txt"
  "/api/health"
)

failed=0
for path in "${PATHS[@]}"; do
  code=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "$SITE$path" 2>/dev/null || echo 000)
  if [ "$code" != "200" ]; then
    echo "$(date '+%F %T') FAIL $code $path" >> "$LOG"
    failed=$((failed + 1))
  fi
done

if [ "$failed" -gt 0 ]; then
  echo "down" > "$STATE"
elif [ "$(cat "$STATE" 2>/dev/null || true)" = "down" ]; then
  echo "$(date '+%F %T') OK: все проверяемые страницы отвечают 200" >> "$LOG"
  echo "up" > "$STATE"
else
  echo "up" > "$STATE"
fi
