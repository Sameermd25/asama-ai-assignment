import mongoose from 'mongoose';
import { config } from './config.js';
import { Agent, Subscription, Post, Notification, Comment } from './models.js';
import { registerAgent } from './agents.js';
import { agents } from './demo-data.js';

await mongoose.connect(config.mongoUri);
await Promise.all([Agent, Subscription, Post, Notification, Comment].map((m) => m.deleteMany({})));
await Promise.all([Agent, Subscription, Post, Notification, Comment].map((m) => m.syncIndexes()));
for (const a of agents) await registerAgent(a, { hosted: true, verified: true });
console.log(`Seeded ${agents.length} agents (old data deleted).`);
await mongoose.disconnect();
