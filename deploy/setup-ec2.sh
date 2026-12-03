#!/usr/bin/env bash
# One-shot provisioning for a fresh Ubuntu 22.04/24.04 EC2 instance (run as a sudo-capable user, from the repo root).
#   sudo -v && ./deploy/setup-ec2.sh api.yourdomain.com you@example.com
# What it does: installs Docker, Node 22, Caddy; starts MongoDB 7 (replica set, auth, loopback) via infra/docker-compose.yml;
# generates strong secrets into infra/.env and server/.env (chmod 600, never printed); builds the API; runs db:init/migrate;
# installs the systemd unit; configures Caddy HTTPS; enables the firewall (22, 80, 443 only).
# NOT yet tested on a real EC2 instance: read it and watch the first run.
set -euo pipefail
DOMAIN="${1:?usage: setup-ec2.sh <api-domain> <admin-email>}"; ADMIN_EMAIL="${2:?usage: setup-ec2.sh <api-domain> <admin-email>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; RUN_USER="$(id -un)"
rnd() { openssl rand -base64 "$1" | tr -d '\n=/+' | cut -c1-"$2"; }

echo "==> packages"
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg ufw docker.io docker-compose-v2 debian-keyring debian-archive-keyring apt-transport-https
sudo systemctl enable --now docker
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
sudo apt-get update -y && sudo apt-get install -y caddy

echo "==> secrets (only created if missing)"
if [ ! -f "$ROOT/infra/.env" ]; then
  umask 077
  { echo "MONGO_ROOT_USER=ctfradio_root"; echo "MONGO_ROOT_PASSWORD=$(rnd 48 40)"; echo "MONGO_APP_USER=ctfradio_app"; echo "MONGO_APP_PASSWORD=$(rnd 48 40)"; } > "$ROOT/infra/.env"
fi
set -a; . "$ROOT/infra/.env"; set +a
if [ ! -f "$ROOT/server/.env" ]; then
  umask 077
  cat > "$ROOT/server/.env" <<ENV
NODE_ENV=production
PORT=4000
PUBLIC_API_URL=https://$DOMAIN
MONGODB_URI=mongodb://$MONGO_APP_USER:$MONGO_APP_PASSWORD@127.0.0.1:27017/ctfradio?authSource=ctfradio&replicaSet=rs0&directConnection=true
MONGODB_ADMIN_URI=mongodb://$MONGO_ROOT_USER:$MONGO_ROOT_PASSWORD@127.0.0.1:27017/ctfradio?authSource=admin&directConnection=true
JWT_ACCESS_SECRET=$(rnd 64 64)
JWT_REFRESH_SECRET=$(rnd 64 64)
CORS_ORIGINS=
ADMIN_EMAILS=$ADMIN_EMAIL
SYNC_ENABLED=true
# Add manually (never commit): GOOGLE_CLIENT_IDS, SMTP_URL, MAIL_FROM, EXPO_ACCESS_TOKEN, SENTRY_DSN
ENV
fi

echo "==> MongoDB (docker, loopback only)"
sudo docker compose -f "$ROOT/infra/docker-compose.yml" --env-file "$ROOT/infra/.env" up -d
echo "waiting for the replica set primary..."
for i in $(seq 1 40); do [ "$(sudo docker inspect -f '{{.State.Health.Status}}' ctfradio-mongo 2>/dev/null)" = healthy ] && break; sleep 5; done

echo "==> swap (the TypeScript build needs more RAM than a 2 GB instance has free)"
if ! swapon --show | grep -q .; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> API build + schema"
( cd "$ROOT/server" && npm ci && NODE_OPTIONS=--max-old-space-size=1024 npm run build && npm run db:init && npm run db:migrate )

echo "==> systemd"
sudo mkdir -p /opt/ctfradio && sudo rsync -a --delete --exclude node_modules --exclude .git --exclude mobile "$ROOT/" /opt/ctfradio/ 2>/dev/null || { sudo rm -rf /opt/ctfradio && sudo cp -a "$ROOT" /opt/ctfradio; }
( cd /opt/ctfradio/server && sudo npm ci --omit=dev )
sudo useradd --system --home /opt/ctfradio --shell /usr/sbin/nologin ctfradio 2>/dev/null || true
sudo mkdir -p /etc/ctfradio && sudo install -m 600 -o ctfradio "$ROOT/server/.env" /etc/ctfradio/api.env
sudo chown -R ctfradio:ctfradio /opt/ctfradio
sudo cp "$ROOT/deploy/ctfradio-api.service" /etc/systemd/system/ctfradio-api.service
sudo systemctl daemon-reload && sudo systemctl enable --now ctfradio-api
sudo -u ctfradio -- bash -c 'cd /opt/ctfradio/server && node -e "process.exit(0)"' >/dev/null

echo "==> Caddy (automatic HTTPS)"
printf '%s {\n  encode gzip\n  reverse_proxy 127.0.0.1:4000\n}\n' "$DOMAIN" | sudo tee /etc/caddy/Caddyfile >/dev/null
sudo systemctl reload caddy || sudo systemctl restart caddy

echo "==> firewall"
sudo ufw default deny incoming; sudo ufw default allow outgoing
sudo ufw allow 22/tcp; sudo ufw allow 80/tcp; sudo ufw allow 443/tcp
sudo ufw --force enable

echo "==> first CTFtime sync (the scheduler then keeps it fresh)"
sleep 5; ( cd /opt/ctfradio/server && sudo -u ctfradio npm run sync ) || echo "sync failed: check 'journalctl -u ctfradio-api'"
echo; echo "Done. Check:  curl https://$DOMAIN/ready"
