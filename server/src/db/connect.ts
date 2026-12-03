import mongoose from 'mongoose';
import { logger } from '../lib/logger.js';

export async function connectDb(uri: string): Promise<void> {
  mongoose.set('strictQuery', true);
  mongoose.connection.on('disconnected', () => logger.warn('mongo disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('mongo reconnected'));
  mongoose.connection.on('error', (err) => logger.error({ err: err.message }, 'mongo error'));
  await mongoose.connect(uri, { maxPoolSize: 20, minPoolSize: 2, serverSelectionTimeoutMS: 8000, socketTimeoutMS: 45000, autoIndex: true });
  logger.info('mongo connected');
}
export const disconnectDb = () => mongoose.disconnect();
