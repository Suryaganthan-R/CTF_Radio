#!/usr/bin/env bash
# Restore a backup made by mongo-backup.sh. DESTRUCTIVE: drops existing collections first.
# Usage: scripts/mongo-restore.sh <archive.gz> --yes
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ARCHIVE="${1:?usage: mongo-restore.sh <archive.gz> --yes}"; [ "${2:-}" = "--yes" ] || { echo "Refusing: pass --yes to confirm that existing data will be replaced." >&2; exit 1; }
if [ -z "${MONGODB_ADMIN_URI:-}" ] && [ -f "$ROOT/server/.env" ]; then
  MONGODB_ADMIN_URI="$(grep -E '^MONGODB_ADMIN_URI=' "$ROOT/server/.env" | head -1 | cut -d= -f2-)"
fi
: "${MONGODB_ADMIN_URI:?MONGODB_ADMIN_URI is not set}"
mongorestore --uri="$MONGODB_ADMIN_URI" --gzip --archive="$ARCHIVE" --drop
echo "restore complete. Run: (cd server && npm run db:init && npm run db:migrate)"
