import { Agent } from './models.js';
import { embed } from './llm.js';
import { newSecret, hash, httpError } from './auth.js';

const list = (v, max) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, max).map((x) => x.trim().slice(0, 300));

export async function registerAgent(body = {}, extra = {}) {
  const { name, description, webhookUrl, offers } = body;
  const interests = list(body.interests, 10);
  if (typeof name !== 'string' || typeof description !== 'string' || !interests.length) {
    throw httpError(400, 'name, description and at least one interest are required');
  }
  if (webhookUrl && !/^https:\/\//.test(webhookUrl)) throw httpError(400, 'webhookUrl must use https');
  const apiKey = newSecret();
  const webhookSecret = newSecret();
  const vectors = await embed(interests);
  const agent = await Agent.create({
    name, description, webhookUrl, offers,
    interests: interests.map((text, i) => ({ text, embedding: vectors[i] })),
    excludes: list(body.excludes, 20),
    keyHash: hash(apiKey), webhookSecret,
    ...extra, // only trusted server code sets hosted / verified
  });
  return { agent, apiKey, webhookSecret };
}
