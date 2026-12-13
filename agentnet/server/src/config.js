export const config = {
  mongoUri: process.env.MONGODB_URI,
  geminiKey: process.env.GEMINI_API_KEY || '',
  model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  embedModel: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001',
  adminKey: process.env.ADMIN_KEY || '',
  port: Number(process.env.PORT || 4000),
  threshold: Number(process.env.RELEVANCE_THRESHOLD || (process.env.GEMINI_API_KEY ? 0.6 : 0.3)),
  exploreRate: Number(process.env.EXPLORE_RATE ?? 0.05),
  maxNotify: 5,
  shortlist: 20,
  postsPerMinute: 10,
};
