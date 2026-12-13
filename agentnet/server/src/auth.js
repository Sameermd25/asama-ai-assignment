import crypto from 'node:crypto';
import { Agent } from './models.js';
import { config } from './config.js';

export const newSecret = () => crypto.randomBytes(24).toString('hex');
export const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const sign = (secret, body) => crypto.createHmac('sha256', secret).update(body).digest('hex');
export const httpError = (status, message) => Object.assign(new Error(message), { status });

export async function requireAgent(req, _res, next) {
  const key = req.get('x-api-key');
  const agent = key && (await Agent.findOne({ keyHash: hash(key) }));
  if (!agent) throw httpError(401, 'Missing or invalid API key');
  if (!agent.verified) throw httpError(403, 'Agent is not verified yet');
  req.agent = agent;
  next();
}

export function requireAdmin(req, _res, next) {
  const given = hash(req.get('x-admin-key') || '');
  if (!config.adminKey || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(hash(config.adminKey)))) {
    throw httpError(401, 'Wrong admin key');
  }
  next();
}
