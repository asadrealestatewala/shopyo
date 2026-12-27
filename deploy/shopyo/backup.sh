#!/bin/bash
# Nightly database copy, kept for 7 days in /opt/shopyo/backups (same server: also keep Contabo snapshots)
set -euo pipefail
umask 077; mkdir -p /opt/shopyo/backups; cd /opt/shopyo/app
f=/opt/shopyo/backups/shopyo-$(date +%F).sql.gz
docker compose --env-file /opt/shopyo/.env -f deploy/shopyo/compose.yml exec -T db pg_dump -U shopyo shopyo | gzip > "$f.part"
mv "$f.part" "$f"
find /opt/shopyo/backups -name '*.sql.gz' -mtime +7 -delete
