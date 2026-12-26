#!/usr/bin/env bash
# Сторож контейнеров padel-russia: раз в минуту (cron) поднимает контейнеры
# проекта, если они остановлены. Появился после 24.12.2026: на хосте случился
# OOM, упал dockerd, и контейнеры не вернулись — Docker не применяет
# restart-политику к тем, кто завершился при мёртвом демоне.
#
# ТРОГАЕТ ТОЛЬКО контейнеры padel-russia (свой compose-проект): чужие
# контейнеры на общем хосте не запускает и не останавливает.
set -u

PROJECT_DIR=${PADEL_DIR:-/opt/padel-russia}
COMPOSE_FILE="$PROJECT_DIR/docker-compose.prod.yml"
LOG=${PADEL_WATCHDOG_LOG:-/var/log/padel-watchdog.log}
LOCK=/tmp/padel-compose.lock

cd "$PROJECT_DIR" || exit 0

# Один экземпляр за раз (тот же lock использует деплой, чтобы не было гонки)
exec 9>"$LOCK"
flock -n 9 || exit 0

for svc in backend frontend; do
  id=$(docker compose -f "$COMPOSE_FILE" ps -q "$svc" 2>/dev/null | head -1)
  running=""
  [ -n "$id" ] && running=$(docker inspect -f '{{.State.Running}}' "$id" 2>/dev/null)
  if [ "$running" != "true" ]; then
    echo "$(date '+%F %T') $svc остановлен (container=${id:-нет}) — поднимаю" >> "$LOG"
    docker compose -f "$COMPOSE_FILE" up -d --no-build "$svc" >> "$LOG" 2>&1
  fi
done

# Не даём логу расти бесконечно
if [ -f "$LOG" ] && [ "$(stat -c%s "$LOG" 2>/dev/null || echo 0)" -gt 1048576 ]; then
  tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi
