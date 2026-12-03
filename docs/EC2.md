# Hosting on AWS EC2 (public API for the app)

## 1. Launch the instance
- AMI **Ubuntu Server 24.04 (or 22.04) LTS**, type **t3.small** or larger (2 GB RAM min; t4g.small ARM also works), 20–30 GB gp3.
- **Elastic IP**: allocate and associate it (otherwise the IP changes on stop/start).
- **Security group**: inbound 22 (your IP only), 80 and 443 (anywhere). **Never open 27017.**
- Key pair: create one and keep the `.pem` private.

## 2. DNS
Create an **A record** `api.yourdomain.com` → the Elastic IP (in Cloudflare set the proxy to *DNS only* at first).
Wait until `dig +short api.yourdomain.com` returns the IP — Caddy needs this to obtain the HTTPS certificate.

## 3. Deploy
```bash
ssh -i key.pem ubuntu@<elastic-ip>
git clone <your repo> CTF_Radio && cd CTF_Radio      # or scp/rsync the folder
./deploy/setup-ec2.sh api.yourdomain.com you@example.com
curl https://api.yourdomain.com/ready
```
The script installs Docker/Node/Caddy, starts MongoDB 7 (replica set, auth, loopback only), generates strong secrets
(never printed) into `infra/.env` and `server/.env`, builds the API, creates collections/indexes, installs the systemd
service, enables HTTPS and the firewall, then runs the first CTFtime sync.

## 4. Add the optional secrets (on the server, not in git)
Edit `/etc/ctfradio/api.env` (chmod 600) and add:
```
GOOGLE_CLIENT_IDS=<web id>,<android id>
SMTP_URL=smtp://<brevo login>:<new brevo key>@smtp-relay.brevo.com:587
MAIL_FROM="CTF Radio <you@yourdomain.com>"
EXPO_ACCESS_TOKEN=<optional>
```
then `sudo systemctl restart ctfradio-api`. Test mail: Settings → forgot password with a real account, and check `journalctl -u ctfradio-api`.

## 5. Point the app at it and rebuild
In `mobile/eas.json` set `"EXPO_PUBLIC_API_URL": "https://api.yourdomain.com"` under the build profile's `env`, then
`eas build -p android --profile preview` (APK) or `--profile production` (AAB for Play Store).

## 6. Operate
- Logs: `journalctl -u ctfradio-api -f`; status: `systemctl status ctfradio-api`; Mongo: `sudo docker logs ctfradio-mongo`.
- Update: `./deploy/update-ec2.sh [admin-email]` from the repo root (pulls, builds, **copies into `/opt/ctfradio`**, restarts and verifies). Building in the clone alone does not change what the service runs.
- Backups: `scripts/mongo-backup.sh` (needs MongoDB Database Tools) or `sudo docker exec ctfradio-mongo mongodump ...`; copy to S3. Take an EBS snapshot schedule as a second layer. Test restores.
- Back up `infra/.env` and `/etc/ctfradio/api.env` somewhere safe: losing them locks you out of the database.
