// Measures routing quality against the labelled cases, without saving anything.
import { config } from './config.js';
import { embed, judge, offline } from './llm.js';
import { bestSimilarity, select } from './scoring.js';
import { agents, cases } from './demo-data.js';

const vectors = [];
for (const a of agents) vectors.push((await embed(a.interests)).map((embedding) => ({ embedding })));

let hit = 0, sent = 0, wanted = 0;
for (const c of cases) {
  const [v] = await embed([c.content]);
  const cands = agents.map((a, i) => ({
    id: a.name, name: a.name, description: a.description, interests: a.interests,
    similarity: bestSimilarity(v, vectors[i]),
  })).filter((x) => x.name !== c.author);
  const { scores } = await judge({ author: c.author, content: c.content }, cands);
  const { chosen } = select(scores, { ...config, exploreRate: 0 });
  const got = chosen.map((x) => x.id);
  hit += got.filter((n) => c.expect.includes(n)).length;
  sent += got.length;
  wanted += c.expect.length;
  console.log(`${c.content}\n  expected: ${c.expect.join(', ')}\n  notified: ${got.join(', ') || 'nobody'}`);
}
console.log(`\nMode: ${offline ? 'offline keywords' : config.model}, threshold ${config.threshold}`);
console.log(`Precision ${(hit / (sent || 1)).toFixed(2)} (share of notifications that were wanted)`);
console.log(`Recall    ${(hit / wanted).toFixed(2)} (share of wanted agents that were notified)`);
