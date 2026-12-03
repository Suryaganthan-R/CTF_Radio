#!/usr/bin/env bash
# Compressed, point-in-time-consistent mongodump of the CTF Radio database.
# Usage: MONGODB_ADMIN_URI='mongodb://...' scripts/mongo-backup.sh [backup_dir] [keep_days]
# The URI is read from the environment (or server/.env) and is never printed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -z "${MONGODB_ADMIN_URI:-}" ] && [ -f "$ROOT/server/.env" ]; then
  MONGODB_ADMIN_URI="$(grep -E '^MONGODB_ADMIN_URI=' "$ROOT/server/.env" | head -1 | cut -d= -f2-)"
fi
: "${MONGODB_ADMIN_URI:?MONGODB_ADMIN_URI is not set}"
DIR="${1:-$ROOT/backups}"; KEEP="${2:-14}"
mkdir -p "$DIR"; chmod 700 "$DIR"
OUT="$DIR/ctfradio-$(date -u +%Y%m%dT%H%M%SZ).archive.gz"
mongodump --uri="$MONGODB_ADMIN_URI" --oplog --gzip --archive="$OUT" 2>/dev/null || \
mongodump --uri="$MONGODB_ADMIN_URI" --gzip --archive="$OUT"
chmod 600 "$OUT"
find "$DIR" -name 'ctfradio-*.archive.gz' -mtime +"$KEEP" -delete
echo "backup written: $OUT ($(du -h "$OUT" | cut -f1))"
