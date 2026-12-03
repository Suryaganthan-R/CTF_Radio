#!/usr/bin/env bash
# Update an already-provisioned EC2 box to the latest code. Run from the repo root:
#   ./deploy/update-ec2.sh [admin-email[,admin-email...]]
# Pulls, builds, copies into /opt/ctfradio (the directory the systemd service actually runs from), restarts, and verifies
# that the new routes are live. Building in ~/CTF_Radio alone does NOT change what is served.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; ADMINS="${1:-}"
cd "$ROOT" && git pull --ff-only

echo "==> build"
( cd server && npm ci && NODE_OPTIONS=--max-old-space-size=1024 npm run build && npm run db:migrate )

echo "==> install into /opt/ctfradio"
sudo rsync -a --delete --exclude node_modules --exclude .git --exclude mobile --exclude .env "$ROOT/" /opt/ctfradio/
( cd /opt/ctfradio/server && sudo npm ci --omit=dev )
sudo chown -R ctfradio:ctfradio /opt/ctfradio

if [ -n "$ADMINS" ]; then
  echo "==> ADMIN_EMAILS=$ADMINS"
  sudo sed -i '/^ADMIN_EMAILS=/d' /etc/ctfradio/api.env
  echo "ADMIN_EMAILS=$ADMINS" | sudo tee -a /etc/ctfradio/api.env >/dev/null
fi

sudo systemctl restart ctfradio-api
sleep 4
echo "==> verify"
sudo systemctl is-active ctfradio-api
code=$(curl -s -o /dev/null -w '%{http_code}' -X PUT http://127.0.0.1:4000/v1/me/avatar)
body=$(curl -s http://127.0.0.1:4000/v1/teams/000000000000000000000000/analytics)
echo "PUT /v1/me/avatar -> HTTP $code (401 = new code is live, 404 = still old)"
echo "GET .../analytics -> $body (should be 'Team not found', not 'Route not found')"
[ "$code" = "401" ] && echo "OK: new version is running." || { echo "NOT UPDATED: check 'journalctl -u ctfradio-api -n 50'"; exit 1; }
