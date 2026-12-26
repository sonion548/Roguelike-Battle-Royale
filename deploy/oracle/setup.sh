#!/bin/bash
# Installs, starts or updates the game on an Ubuntu machine.
#   sudo bash deploy/oracle/setup.sh mygame.duckdns.org    the first time, with the web address of the game
#   sudo bash deploy/oracle/setup.sh                       after "git pull", to start the new version
#   sudo bash deploy/oracle/setup.sh backup                writes all accounts to a file in ~/backups
set -e
cd "$(dirname "$0")"
umask 077 # the password file and backups are for this user only
if [ "$1" = backup ]; then
  D=$(eval echo "~${SUDO_USER:-root}")/backups; F=$D/galebreak-$(date +%Y%m%d-%H%M%S).dump
  mkdir -p "$D"
  docker compose exec -T db pg_dump -U game -Fc game > "$F" || { rm -f "$F"; exit 1; }
  [ -z "$SUDO_USER" ] || chown -R "$SUDO_USER" "$D"
  echo "Saved $F"; exit
fi
if ! docker compose version >/dev/null 2>&1; then
  apt-get update -qq && apt-get install -y -qq docker.io docker-compose-v2
fi
[ -f .env ] || [ -n "$1" ] || { echo "The first time, add the web address: setup.sh mygame.duckdns.org"; exit 1; }
# The password is made once: the database keeps the first one it was started with.
[ -f .env ] || echo "DB_PASSWORD=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')" > .env
[ -z "$1" ] || { sed -i '/^SITE=/d' .env; echo "SITE=$1" >> .env; }
docker compose up -d --build --wait
docker image prune -f >/dev/null
echo "Running at https://$(sed -n 's/^SITE=//p' .env)"
