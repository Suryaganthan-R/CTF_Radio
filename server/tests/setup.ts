import 'dotenv/config';
if (!process.env.MONGODB_TEST_URI) throw new Error('MONGODB_TEST_URI is required to run tests (never run tests against the real DB)');
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI;
process.env.SYNC_ENABLED = 'false';
process.env.ADMIN_EMAILS = 'root-admin@example.com';
process.env.SMTP_URL = '';
process.env.GOOGLE_CLIENT_IDS = '';
process.env.PASSWORD_AUTH_ENABLED = 'true';
