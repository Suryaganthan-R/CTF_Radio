# MongoDB (self-hosted Community Server)

CTF Radio uses MongoDB Community Server 7.x that **you** host. Atlas is not used or required.
Only the API connects to it; the mobile app never does.

## Why a replica set?
Account deletion and team creation use multi-document transactions, which need a replica set. A
single-node set is enough.

## Option A — Docker (dev/staging)
`docker compose -f infra/docker-compose.yml --env-file infra/.env up -d` starts `mongo:7.0` with
`--auth --replSet rs0 --keyFile`, bound to `127.0.0.1:27017`. The init script creates a `readWrite`
app user on the `ctfradio` database.

## Option B — native install on a VPS (production, Ubuntu/Debian)
1. Install `mongodb-org` 7.0 from MongoDB's official apt repo; `sudo systemctl enable --now mongod`.
2. Edit `/etc/mongod.conf`:
   ```yaml
   net: { port: 27017, bindIp: 127.0.0.1 }      # add the private IP only if the API is on another host
   security: { authorization: enabled, keyFile: /etc/mongo/keyfile }
   replication: { replSetName: rs0 }
   ```
   `openssl rand -base64 756 > /etc/mongo/keyfile; chown mongodb: /etc/mongo/keyfile; chmod 400 /etc/mongo/keyfile`
3. Create users with `mongosh` (first run before enabling auth, or via the localhost exception):
   ```js
   rs.initiate({_id:'rs0',members:[{_id:0,host:'localhost:27017'}]})
   use admin
   db.createUser({user:'ctfradio_root',pwd:passwordPrompt(),roles:['root']})
   use ctfradio
   db.createUser({user:'ctfradio_app',pwd:passwordPrompt(),roles:[{role:'readWrite',db:'ctfradio'}]})
   ```
4. Firewall: do **not** expose 27017 publicly. Use `ufw allow` only from the API host if remote.
5. Connection strings (in `server/.env`, never committed):
   - `MONGODB_URI=mongodb://ctfradio_app:***@localhost:27017/ctfradio?authSource=ctfradio&replicaSet=rs0`
   - `MONGODB_ADMIN_URI=mongodb://ctfradio_root:***@localhost:27017/ctfradio?authSource=admin&directConnection=true`
     (used only by `db:init` / `db:migrate`; the running API uses the least-privilege URI)

## Schema management
`npm run db:init` creates the 15 collections with `$jsonSchema` validators; `npm run db:migrate` applies
numbered migrations from `server/scripts/migrations` and records them. Indexes include unique keys
(email, username, CTFtime id, bookmarks) and TTL indexes (refresh tokens, reset tokens, sync runs,
audit/error logs, notifications, expired recruitment posts).

## Backups and restore
```bash
scripts/mongo-backup.sh /var/backups/ctfradio 14     # gzip archive, keeps 14 days
scripts/mongo-restore.sh /var/backups/ctfradio/ctfradio-<ts>.archive.gz --yes
```
Schedule with cron: `17 3 * * * /opt/ctfradio/scripts/mongo-backup.sh /var/backups/ctfradio 14`.
Copy archives off-host. **Test a restore into a scratch instance regularly**; an untested backup is not a backup.
Needs `mongodump`/`mongorestore` (MongoDB Database Tools).

## Health monitoring
- `GET /health` (liveness), `GET /ready` (DB reachable), and admin **Health** tab / `GET /v1/admin/health`
  (ping, replica state, data size, last sync, error counts).
- `mongosh --eval 'rs.status().myState'` should print `1` (PRIMARY).
- Watch disk space for `/var/lib/mongodb`; WiredTiger fails hard when the disk fills.

## Recovery
- *Process crashed:* `systemctl restart mongod` (journal recovery is automatic).
- *Corrupt data / bad deploy:* stop the API, restore the latest archive, run `db:init && db:migrate`, start the API, then `npm run sync` to refresh events.
- *Lost keyfile:* generate a new one and restart; users/data are unaffected.
