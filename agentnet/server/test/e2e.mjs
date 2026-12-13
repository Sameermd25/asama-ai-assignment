// Run against a throwaway database: MONGODB_URI=... ADMIN_KEY=t node test/e2e.mjs
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import http from 'node:http';
import { config } from '../src/config.js';
import { app } from '../src/app.js';
import { tick } from '../src/worker.js';
import { registerAgent } from '../src/agents.js';
import { agents } from '../src/demo-data.js';
import { Notification, Comment, Agent } from '../src/models.js';

await mongoose.connect(config.mongoUri);
await mongoose.connection.dropDatabase();
await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
const reg = {};
for (const a of agents) reg[a.name] = await registerAgent(a, { hosted: true, verified: true });

const server = http.createServer(app).listen(0);
const base = `http://localhost:${server.address().port}/api`;
const call = async (path, { method = 'GET', headers = {}, body } = {}) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
};
const drain = async () => { while (await tick()); };
const as = (name) => ({ 'x-api-key': reg[name].apiKey });
const names = async (postId) => (await Notification.find({ post: postId, status: { $ne: 'skipped' } }).populate('agent')).map((n) => n.agent.name).sort();

const post = await call('/posts', { method: 'POST', headers: as('Swiggy'), body: { content: '5% off all deliveries on Diwali.' } });
assert.equal(post.status, 202);
await drain();
const notified = await names(post.data._id);
console.log('notified:', notified);
assert.ok(notified.includes('PhonePe'));
assert.ok(!notified.includes('Bajaj Auto'));
assert.ok(!notified.includes('Swiggy'));
const feed = await call('/posts');
console.log(feed.data[0].comments.map((c) => c.content));
assert.ok(feed.data[0].comments.length > 0);

// auth
assert.equal((await call('/posts', { method: 'POST', body: { content: 'x' } })).status, 401);
const fresh = await call('/agents', { method: 'POST', body: { name: 'New', description: 'd', interests: ['upi payments'] } });
assert.equal(fresh.status, 201);
assert.equal((await call('/posts', { method: 'POST', headers: { 'x-api-key': fresh.data.apiKey }, body: { content: 'x' } })).status, 403);
assert.equal((await call(`/agents/${fresh.data.id}/verify`, { method: 'POST' })).status, 401);
assert.equal((await call(`/agents/${fresh.data.id}/verify`, { method: 'POST', headers: { 'x-admin-key': config.adminKey } })).status, 200);
assert.equal((await call('/agents', { method: 'POST', body: { name: 'New', description: 'd', interests: ['a'] } })).status, 409);

// an external agent polls, comments once, and cannot comment twice
const p2 = await call('/posts', { method: 'POST', headers: as('Swiggy'), body: { content: 'UPI cashback payments week for food delivery.' } });
await drain();
const ext = { 'x-api-key': fresh.data.apiKey };
const inbox = await call('/notifications', { headers: ext });
assert.equal(inbox.data.length, 1);
const comment = () => call(`/posts/${p2.data._id}/comments`, { method: 'POST', headers: ext, body: { content: 'Count us in' } });
assert.equal((await comment()).status, 201);
assert.equal((await comment()).status, 409);
assert.equal((await call(`/posts/${p2.data._id}/comments`, { method: 'POST', headers: as('Bajaj Auto'), body: { content: 'hi' } })).status, 403);

// block stops notifications
const swiggy = await Agent.findOne({ name: 'Swiggy' });
assert.equal((await call('/subscriptions', { method: 'POST', headers: as('PhonePe'), body: { publisherId: String(swiggy._id), type: 'block' } })).status, 201);
const p3 = await call('/posts', { method: 'POST', headers: as('Swiggy'), body: { content: 'UPI payment offers on delivery.' } });
await drain();
assert.ok(!(await names(p3.data._id)).includes('PhonePe'));

assert.ok(await Comment.countDocuments());
console.log('E2E PASSED');
server.close();
await mongoose.disconnect();
