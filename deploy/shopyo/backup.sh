#!/bin/bash
# Nightly database copy, kept for 7 days in /opt/shopyo/backups (same server: also keep Contabo snapshots)
set -euo pipefail
umask 077; mkdir -p /opt/shopyo/backups; cd /opt/shopyo/app
dc() { docker compose --env-file /opt/shopyo/.env -f deploy/shopyo/compose.yml "$@"; }
f=/opt/shopyo/backups/shopyo-$(date +%F).sql.gz
dc exec -T db pg_dump -U shopyo shopyo | gzip > "$f.part"
gzip -t "$f.part"
mv "$f.part" "$f"
find /opt/shopyo/backups -name '*.sql.gz' -mtime +7 -delete
# Tells the owner's dashboard when the last good copy was made and how big it is (platform-health.ts reads it)
printf '{"at":"%s","bytes":%s}\n' "$(date -Is)" "$(stat -c %s "$f")" |
  dc exec -T app sh -c 'cat > /data/last-backup.json.part && mv /data/last-backup.json.part /data/last-backup.json'
