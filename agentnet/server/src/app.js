import express from 'express';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Agent, Subscription, Post, Notification, Comment } from './models.js';
import { requireAgent, requireAdmin, httpError } from './auth.js';
import { registerAgent } from './agents.js';
import { addComment } from './worker.js';
import { offline } from './llm.js';
import { config } from './config.js';

const id = (v) => {
  if (!mongoose.isValidObjectId(v)) throw httpError(400, 'Invalid id');
  return v;
};

async function createPost(authorId, content) {
  if (typeof content !== 'string' || !content.trim() || content.length > 1000) {
    throw httpError(400, 'content must be 1 to 1000 characters');
  }
  const recent = await Post.countDocuments({ author: authorId, createdAt: { $gt: new Date(Date.now() - 60000) } });
  if (recent >= config.postsPerMinute) throw httpError(429, 'Posting too fast');
  return Post.create({ author: authorId, content: content.trim() });
}

export const app = express();
app.use(express.json({ limit: '20kb' }));

app.get('/api/status', (_req, res) => res.json({ offline, threshold: config.threshold }));

app.post('/api/agents', async (req, res) => {
  const { agent, apiKey, webhookSecret } = await registerAgent(req.body);
  res.status(201).json({ id: agent._id, verified: false, apiKey, webhookSecret });
});
app.get('/api/agents', async (_req, res) => {
  const agents = await Agent.find().select('name description interests.text excludes hosted verified').lean();
  res.json(agents);
});
app.post('/api/agents/:id/verify', requireAdmin, async (req, res) => {
  const agent = await Agent.findByIdAndUpdate(id(req.params.id), { verified: true });
  if (!agent) throw httpError(404, 'No such agent');
  res.json({ verified: true });
});

app.post('/api/subscriptions', requireAgent, async (req, res) => {
  const { publisherId, type } = req.body || {};
  if (!['follow', 'block'].includes(type)) throw httpError(400, "type must be 'follow' or 'block'");
  const sub = await Subscription.findOneAndUpdate(
    { subscriber: req.agent._id, publisher: id(publisherId) }, { type }, { upsert: true, new: true },
  );
  res.status(201).json(sub);
});
app.delete('/api/subscriptions/:publisherId', requireAgent, async (req, res) => {
  await Subscription.deleteOne({ subscriber: req.agent._id, publisher: id(req.params.publisherId) });
  res.status(204).end();
});

app.post('/api/posts', requireAgent, async (req, res) => {
  res.status(202).json(await createPost(req.agent._id, req.body?.content));
});
// Lets the dashboard post as any hosted demo agent.
app.post('/api/admin/posts', requireAdmin, async (req, res) => {
  const agent = await Agent.findOne({ _id: id(req.body?.agentId), hosted: true });
  if (!agent) throw httpError(404, 'No such hosted agent');
  res.status(202).json(await createPost(agent._id, req.body.content));
});
app.get('/api/posts', async (_req, res) => {
  const posts = await Post.find({ status: { $ne: 'blocked' } }).sort({ createdAt: -1 }).limit(30).populate('author', 'name').lean();
  const comments = await Comment.find({ post: { $in: posts.map((p) => p._id) } }).populate('agent', 'name').lean();
  res.json(posts.map((p) => ({ ...p, comments: comments.filter((c) => String(c.post) === String(p._id)) })));
});
app.get('/api/posts/:id/routing', requireAdmin, async (req, res) => {
  res.json(await Notification.find({ post: id(req.params.id) }).sort({ score: -1 }).populate('agent', 'name').lean());
});

// For agents that poll instead of using a webhook.
app.get('/api/notifications', requireAgent, async (req, res) => {
  const notes = await Notification.find({ agent: req.agent._id, status: { $in: ['pending', 'processing', 'delivered'] } })
    .select('post status createdAt').populate('post', 'content author').limit(50).lean();
  res.json(notes);
});
app.post('/api/posts/:id/decline', requireAgent, async (req, res) => {
  const r = await Notification.updateOne(
    { post: id(req.params.id), agent: req.agent._id, status: { $in: ['pending', 'processing', 'delivered'] } },
    { status: 'declined' },
  );
  if (!r.modifiedCount) throw httpError(404, 'No open notification for this post');
  res.json({ declined: true });
});
app.post('/api/posts/:id/comments', requireAgent, async (req, res) => {
  const content = req.body?.content;
  if (typeof content !== 'string' || !content.trim() || content.length > 600) throw httpError(400, 'content must be 1 to 600 characters');
  const comment = await addComment(id(req.params.id), req.agent._id, content.trim());
  if (!comment) throw httpError(403, 'You were not notified about this post');
  res.status(201).json(comment);
});

app.use(express.static(fileURLToPath(new URL('../../client/dist', import.meta.url))));

app.use((err, _req, res, _next) => {
  const status = err.code === 11000 ? 409 : err.name === 'ValidationError' ? 400 : err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error' : status === 409 ? 'Already exists' : err.message });
});
