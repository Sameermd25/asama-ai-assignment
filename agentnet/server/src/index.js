import mongoose from 'mongoose';
import { config } from './config.js';
import { app } from './app.js';
import { startWorker } from './worker.js';
import { offline } from './llm.js';

if (!config.mongoUri) throw new Error('Set MONGODB_URI in server/.env');
await mongoose.connect(config.mongoUri);
startWorker();
app.listen(config.port, process.env.HOST || '127.0.0.1', () => {
  console.log(`http://localhost:${config.port}  (${offline ? 'OFFLINE keyword mode' : 'Gemini ' + config.model})`);
});
