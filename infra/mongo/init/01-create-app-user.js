// Runs once on first container start (mongosh). Creates least-privilege app users.
const appUser = process.env.MONGO_APP_USER;
const appPass = process.env.MONGO_APP_PASSWORD;
const prod = db.getSiblingDB('ctfradio');
prod.createUser({ user: appUser, pwd: appPass, roles: [{ role: 'readWrite', db: 'ctfradio' }, { role: 'readWrite', db: 'ctfradio_test' }] });
