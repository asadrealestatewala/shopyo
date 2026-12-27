#!/bin/bash
# Connects Shopyo to Resend, sends you a test email, then opens seller sign-ups. Safe to run again.
#   /opt/shopyo/app/deploy/shopyo/connect-email.sh
set -euo pipefail
ENV=/opt/shopyo/.env
[ "$(id -u)" = 0 ] && [ -f "$ENV" ] || { echo "Run this as root on the Shopyo server."; exit 1; }
DOMAIN=$(sed -n 's/^DOMAIN=//p' "$ENV")
cd /opt/shopyo/app
dc() { docker compose --env-file "$ENV" -f deploy/shopyo/compose.yml "$@"; }

read -rsp "Paste your Resend API key, then press Enter (it stays hidden): " KEY </dev/tty; echo
KEY=$(printf %s "$KEY" | tr -d '[:space:]')
[[ $KEY =~ ^re_[A-Za-z0-9_]+$ ]] || { echo "That doesn't look like a Resend key. It should start with re_. Nothing was changed."; exit 1; }

TO=$(dc exec -T db psql -U shopyo -Atc "select email from \"user\" where role = 'superadmin' order by created_at limit 1" </dev/null)
echo "Sending a test email to $TO ..."
# The key goes in through stdin, so it never shows in the list of running programs
CODE=$(printf 'header = "Authorization: Bearer %s"\n' "$KEY" | curl -sS -K - -o /tmp/shopyo-resend.json -w '%{http_code}' \
  -H 'Content-Type: application/json' https://api.resend.com/emails \
  -d "{\"from\":\"Shopyo <hello@$DOMAIN>\",\"to\":[\"$TO\"],\"subject\":\"Shopyo email works\",\"text\":\"Your Shopyo server can now send email from $DOMAIN.\"}")
if [ "$CODE" != 200 ]; then
  echo "Resend refused it, so nothing was changed:"; cat /tmp/shopyo-resend.json; echo; rm -f /tmp/shopyo-resend.json; exit 1
fi
rm -f /tmp/shopyo-resend.json

umask 077
{ grep -vE '^(RESEND_API_KEY|OPEN_SIGNUP)=' "$ENV"; printf 'RESEND_API_KEY=%s\nOPEN_SIGNUP=true\n' "$KEY"; } > "$ENV.new"
mv "$ENV.new" "$ENV"
dc up -d --wait app
printf '\n\e[1;32m%s\e[0m\n' "Done. Email is on, and sellers can sign up at https://$DOMAIN/admin/signup"
