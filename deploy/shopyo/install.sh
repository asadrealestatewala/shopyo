#!/bin/bash
# Puts Shopyo on a fresh Ubuntu or Debian server. Safe to run again.
#   curl -fsSL https://raw.githubusercontent.com/asadrealestatewala/shopyo/main/deploy/shopyo/install.sh | bash
main() {
  set -euo pipefail
  DOMAIN=${DOMAIN:-shopyo.co}
  REPO=https://github.com/asadrealestatewala/shopyo
  say() { printf '\n\e[1;35m%s\e[0m\n' "$*"; }
  [ "$(id -u)" = 0 ] || { echo "Please run this as root."; exit 1; }

  if [ ! -f /opt/shopyo/.env ] && ss -Hltn '( sport = :80 or sport = :443 )' | grep -q .; then
    echo "Something is already using this server's web ports (80/443), so I stopped. Nothing was changed."
    exit 1
  fi

  say "1/5  Getting the server ready"
  command -v git >/dev/null && command -v curl >/dev/null || { apt-get update -q; apt-get install -yq git curl ca-certificates; }
  command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
  command -v crontab >/dev/null || { apt-get update -q; apt-get install -yq cron; }

  say "2/5  Downloading Shopyo"
  mkdir -p /opt/shopyo; chmod 700 /opt/shopyo
  if [ -d /opt/shopyo/app/.git ]; then
    git -C /opt/shopyo/app fetch -q --depth 1 origin main; git -C /opt/shopyo/app reset -q --hard FETCH_HEAD
  else
    git clone -q --depth 1 "$REPO" /opt/shopyo/app
  fi
  if [ ! -f /opt/shopyo/.env ]; then
    (umask 077; printf 'DOMAIN=%s\nDB_PASSWORD=%s\nSHOPNEX_SECRET=%s\nOPEN_SIGNUP=false\n' "$DOMAIN" \
      "$(openssl rand -hex 24)" "$(openssl rand -hex 32)" > /opt/shopyo/.env)
  fi
  cd /opt/shopyo/app
  dc() { docker compose --env-file /opt/shopyo/.env -f deploy/shopyo/compose.yml "$@"; }

  say "3/5  Building Shopyo (this can take 10 minutes or more)"
  dc build

  say "4/5  Your owner account"
  : </dev/tty 2>/dev/null || { echo "Please run this from a normal terminal window, so I can ask for your email."; exit 1; }
  dc up -d --wait db
  dc run --rm --no-deps -T app pnpm db:migrate </dev/null
  if [ "$(dc exec -T db psql -U shopyo -Atc 'select count(*) from "user"' </dev/null)" = 0 ]; then
    until
      read -rp "Email for the owner account: " OWNER_EMAIL </dev/tty
      read -rsp "Choose a password (8+ characters, it stays hidden): " OWNER_PASSWORD </dev/tty; echo
      export OWNER_EMAIL OWNER_PASSWORD
      dc run --rm --no-deps -T -e OWNER_EMAIL -e OWNER_PASSWORD app pnpm --silent --filter @shopnex/auth create-owner </dev/null
    do echo "Let's try that again."; done
    unset OWNER_PASSWORD
  fi

  say "5/5  Starting Shopyo"
  dc up -d --wait app
  git rev-parse HEAD > /opt/shopyo/last-tried
  chmod +x deploy/shopyo/*.sh
  { crontab -l 2>/dev/null | grep -v /opt/shopyo/ || true
    echo '*/5 * * * * /opt/shopyo/app/deploy/shopyo/update.sh >> /opt/shopyo/update.log 2>&1'
    echo '15 3 * * * /opt/shopyo/app/deploy/shopyo/backup.sh >> /opt/shopyo/backup.log 2>&1'
  } | crontab -
  say "Done. Open https://$DOMAIN and log in at https://$DOMAIN/admin"
}
main "$@"
