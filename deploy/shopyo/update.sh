#!/bin/bash
# Every 5 minutes (cron): when main on GitHub changed, rebuild and restart. A failed build leaves the running site alone.
set -euo pipefail
exec 9>/var/lock/shopyo-update.lock; flock -n 9 || exit 0
cd /opt/shopyo/app
git fetch -q --depth 1 origin main
new=$(git rev-parse FETCH_HEAD)
[ "$new" = "$(cat /opt/shopyo/last-tried 2>/dev/null || true)" ] && exit 0
echo "$new" > /opt/shopyo/last-tried
echo "$(date -Is) updating to $new"
git reset -q --hard "$new"
docker compose --env-file /opt/shopyo/.env -f deploy/shopyo/compose.yml up -d --build
docker image prune -f >/dev/null
