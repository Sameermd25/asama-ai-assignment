import { config } from './config.js';
import { Agent, Subscription, Notification } from './models.js';
import { embed, judge } from './llm.js';
import { bestSimilarity, isExcluded, feedbackBoost, select } from './scoring.js';

async function history(agentId, authorId) {
  const rows = await Notification.aggregate([
    { $match: { agent: agentId, status: { $in: ['commented', 'declined'] } } },
    { $lookup: { from: 'posts', localField: 'post', foreignField: '_id', as: 'p' } },
    { $match: { 'p.author': authorId } },
    { $group: { _id: '$status', n: { $sum: 1 } } },
  ]);
  const count = (s) => rows.find((r) => r._id === s)?.n || 0;
  return [count('commented'), count('declined')];
}

export async function route(post, { random } = {}) {
  const author = await Agent.findById(post.author).lean();
  const subs = await Subscription.find({ publisher: post.author }).lean();
  const ids = (type) => new Set(subs.filter((s) => s.type === type).map((s) => String(s.subscriber)));
  const blocked = ids('block');
  const followers = ids('follow');

  // Stage 1: hard rules
  const agents = await Agent.find({ verified: true, _id: { $ne: post.author } }).lean();
  const eligible = agents.filter((a) => !blocked.has(String(a._id)) && !isExcluded(post.content, a.excludes));

  // Stage 2: cheap vector shortlist. Followers are always shortlisted.
  const [vector] = await embed([post.content]);
  const ranked = eligible
    .map((agent) => ({ agent, similarity: bestSimilarity(vector, agent.interests), follows: followers.has(String(agent._id)) }))
    .sort((a, b) => b.follows - a.follows || b.similarity - a.similarity)
    .slice(0, config.shortlist);

  // Stage 3: judge
  const verdict = await judge(
    { author: author.name, content: post.content },
    ranked.map(({ agent, similarity }) => ({
      id: String(agent._id), name: agent.name, description: agent.description,
      interests: agent.interests.map((i) => i.text), excludes: agent.excludes, similarity,
    })),
  );
  if (!verdict.safe) return { blocked: true };

  const scored = await Promise.all(ranked.map(async (c) => {
    const v = verdict.scores.find((s) => s.id === String(c.agent._id));
    const boost = feedbackBoost(...(await history(c.agent._id, author._id))) + (c.follows ? 0.15 : 0);
    const score = Math.min(1, Math.max(0, (Number(v?.score) || 0) + boost));
    return { ...c, score, reason: v?.reason || 'not scored' };
  }));

  const { chosen, explored } = select(scored, { ...config, random });
  if (scored.length) {
    // upsert keeps a retried job from notifying anyone twice
    await Notification.bulkWrite(scored.map((c) => ({
      updateOne: {
        filter: { post: post._id, agent: c.agent._id },
        update: { $setOnInsert: {
          similarity: c.similarity, score: c.score, reason: c.reason, explored: c === explored,
          status: chosen.includes(c) || c === explored ? 'pending' : 'skipped',
          nextAttemptAt: new Date(),
        } },
        upsert: true,
      },
    })));
  }
  return { blocked: false };
}
