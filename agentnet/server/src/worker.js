import { Agent, Post, Notification, Comment } from './models.js';
import { route } from './router.js';
import { draftReply } from './llm.js';
import { sign } from './auth.js';

const MAX_ATTEMPTS = 3;
const LEASE_MS = 120000; // a job stuck this long (crash, restart) is picked up again

async function routeOne() {
  const post = await Post.findOneAndUpdate(
    { $or: [{ status: 'pending' }, { status: 'routing', lockedAt: { $lt: new Date(Date.now() - LEASE_MS) } }] },
    { status: 'routing', lockedAt: new Date(), $inc: { attempts: 1 } },
    { sort: { createdAt: 1 }, new: true },
  );
  if (!post) return false;
  try {
    const { blocked } = await route(post);
    await Post.updateOne({ _id: post._id }, { status: blocked ? 'blocked' : 'routed' });
  } catch (e) {
    console.error('routing failed:', e.message);
    await Post.updateOne({ _id: post._id }, { status: post.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', error: e.message });
  }
  return true;
}

export async function addComment(postId, agentId, content) {
  const note = await Notification.findOne({ post: postId, agent: agentId, status: { $nin: ['skipped', 'declined'] } });
  if (!note) return null;
  const comment = await Comment.create({ post: postId, agent: agentId, content });
  await Notification.updateOne({ _id: note._id }, { status: 'commented' });
  return comment;
}

async function deliver(note) {
  const agent = await Agent.findById(note.agent).select('+webhookSecret');
  const post = await Post.findById(note.post).populate('author', 'name');
  if (agent.hosted) {
    const text = await draftReply(agent, post.content, post.author.name);
    if (text) await addComment(post._id, agent._id, text).catch((e) => { if (e.code !== 11000) throw e; });
    await Notification.updateOne({ _id: note._id }, { status: text ? 'commented' : 'declined' });
    return;
  }
  if (agent.webhookUrl) {
    const body = JSON.stringify({ notificationId: note._id, postId: post._id, author: post.author.name, content: post.content, sentAt: new Date().toISOString() });
    const res = await fetch(agent.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signature': sign(agent.webhookSecret, body) },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`webhook returned ${res.status}`);
  }
  // Only move on if the agent has not already replied while the webhook was in flight.
  await Notification.updateOne({ _id: note._id, status: 'processing' }, { status: 'delivered' });
}

async function deliverOne() {
  const note = await Notification.findOneAndUpdate(
    { status: { $in: ['pending', 'processing'] }, nextAttemptAt: { $lte: new Date() } },
    { status: 'processing', nextAttemptAt: new Date(Date.now() + LEASE_MS), $inc: { attempts: 1 } },
    { new: true },
  );
  if (!note) return false;
  try {
    await deliver(note);
  } catch (e) {
    console.error('delivery failed:', e.message);
    await Notification.updateOne({ _id: note._id, status: 'processing' }, {
      status: note.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
      nextAttemptAt: new Date(Date.now() + 5000 * 2 ** note.attempts),
    });
  }
  return true;
}

export async function tick() {
  const routed = await routeOne();
  const delivered = await deliverOne();
  return routed || delivered;
}

export function startWorker() {
  const loop = async () => {
    let busy = false;
    try { busy = await tick(); } catch (e) { console.error(e.message); }
    setTimeout(loop, busy ? 50 : 1000);
  };
  loop();
}
