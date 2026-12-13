import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { realSystem } from './tools.js';
import { demoSystem } from './demo.js';
import { gemini, ollama, noModel } from './llm.js';

try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch { /* .env is optional */ }

const demo = process.argv.includes('--demo');
if (!demo && process.platform !== 'linux') {
  console.log('This needs Linux. On other systems run: npm run demo');
  process.exit(1);
}

const { LLM, GEMINI_API_KEY: key, GEMINI_MODEL, OLLAMA_MODEL } = process.env;
const mode = LLM || (key ? 'gemini' : 'none');
const options = { sys: demo ? demoSystem() : realSystem(), onTool: (n) => console.log(`  [checking: ${n}]`) };

let ask;
if (mode === 'gemini') {
  if (!key) { console.log('Set GEMINI_API_KEY in .env, or use LLM=none'); process.exit(1); }
  ask = gemini({ ...options, key, model: GEMINI_MODEL || 'gemini-3.5-flash-lite' });
  console.log('Cloud mode: your questions and hardware facts are sent to Google.');
} else if (mode === 'ollama') {
  ask = ollama({ ...options, model: OLLAMA_MODEL || 'qwen2.5:3b' });
  console.log('Local mode: nothing leaves this computer.');
} else {
  ask = noModel(options);
  console.log('No-AI mode: shows raw facts. Nothing leaves this computer.');
}
if (demo) console.log('DEMO: the data below is made up, not from your computer.');
console.log("Ask about your hardware. Type 'exit' to quit.\n");

const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
rl.prompt();
for await (const line of rl) {
  const q = line.trim();
  if (q === 'exit' || q === 'quit') break;
  if (q) {
    try {
      console.log(`\n${await ask(q.slice(0, 500))}\n`);
    } catch (e) {
      console.log(`\nSorry: ${e.message}\n`);
    }
  }
  rl.prompt();
}
rl.close();
