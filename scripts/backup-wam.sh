#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/home/nexa/wam-app}"
BACKUP_DIR="${BACKUP_DIR:-/home/nexa/wam-backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"

set -a
. "$APP_DIR/.env"
set +a

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$BACKUP_DIR/$timestamp"
mkdir -p "$target"

pg_dump "$DATABASE_URL" --format=custom --file="$target/wam.pg.dump"
tar -C "$APP_DIR" -czf "$target/uploads.tar.gz" uploads
cp -a "$APP_DIR/.env" "$target/env.snapshot"

find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime "+$KEEP_DAYS" -exec rm -rf {} +

echo "$target"
