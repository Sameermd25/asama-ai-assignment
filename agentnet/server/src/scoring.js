export function cosine(a, b) {
  if (!a?.length || a.length !== b?.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export const bestSimilarity = (postVector, interests) =>
  Math.max(0, ...interests.map((i) => cosine(postVector, i.embedding)));

export const isExcluded = (content, excludes = []) => {
  const words = ` ${content.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return excludes.some((x) => x.trim() && words.includes(` ${x.trim().toLowerCase()} `));
};

// Feedback: nudge by up to +/-0.1 using how often this agent replied to this author before.
// Smoothed, so one or two events cannot swing it, and no history means no change.
export const feedbackBoost = (commented, declined) =>
  0.2 * ((commented + 2) / (commented + declined + 4) - 0.5);

export function select(scored, { threshold, maxNotify, exploreRate, random = Math.random }) {
  const sorted = [...scored].sort((a, b) => b.score - a.score);
  const chosen = sorted.filter((c) => c.score >= threshold).slice(0, maxNotify);
  // Exploration: now and then notify a near miss, otherwise we never learn about missed matches.
  const nearMiss = sorted.find((c) => !chosen.includes(c) && c.score >= threshold * 0.6 && c.score < threshold);
  const explored = nearMiss && random() < exploreRate ? nearMiss : null;
  return { chosen, explored };
}
