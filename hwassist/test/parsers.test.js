import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/parsers.js';
import { runTool } from '../src/tools.js';
import { demoSystem } from '../src/demo.js';
import { gemini, matchTools } from '../src/llm.js';

test('memory: slots and maximum, ignoring "Volatile Size"', async () => {
  const m = (await runTool('get_memory', demoSystem())).from_firmware;
  assert.equal(m.total_slots, 2);
  assert.equal(m.free_slots, 1);
  assert.equal(m.installed_gb, 16);
  assert.equal(m.can_add_up_to_gb, 48);
  assert.equal(m.estimated_max_per_slot_gb, 32);
});
test('unknown tools are refused', async () => {
  assert.match((await runTool('rm -rf /', demoSystem())).error, /not an allowed/);
  assert.match((await runTool('toString', demoSystem())).error, /not an allowed/);
});
test('missing permission is reported, not guessed', async () => {
  const sys = { ...demoSystem(), run: async () => { throw Object.assign(new Error('x'), { stderr: 'sudo: a password is required' }); } };
  const m = await runTool('get_memory', sys);
  assert.match(m.from_firmware.unavailable, /root/);
  assert.ok(m.from_kernel.usable_gib > 15);
});
test('missing tool is reported', async () => {
  const sys = { ...demoSystem(), run: async () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); } };
  assert.match((await runTool('get_cpu', sys)).unavailable, /not found/);
});
test('gpu and storage parsing', () => {
  const g = P.parseLspci('01:00.0 "3D controller" "NVIDIA" "GPU X" -r a1 "" ""\n00:1f.0 "ISA bridge" "Intel" "Y" "" ""');
  assert.equal(g.length, 1);
  assert.equal(g[0].device, 'GPU X');
  const d = P.parseLsblk('{"blockdevices":[{"name":"sda","size":"1000","type":"disk","rota":"1","tran":"sata"}]}');
  assert.equal(d[0].kind, 'SATA hard disk');
});
test('keyword routing', () => {
  assert.deepEqual(matchTools('Is my SSD NVMe?'), ['get_storage']);
  assert.deepEqual(matchTools('and what about the GPU?'), ['get_gpu']);
});
test('tool-calling loop and follow-up history (fake model)', async () => {
  const sent = [], used = [];
  const replies = [
    { parts: [{ functionCall: { id: '1', name: 'get_gpu', args: {} }, thoughtSignature: 'abc' }], role: 'model' },
    { parts: [{ text: 'One GPU.' }], role: 'model' },
    { parts: [{ text: 'Follow-up.' }], role: 'model' },
  ];
  const real = global.fetch;
  global.fetch = async (_url, o) => { sent.push(JSON.parse(o.body)); return new Response(JSON.stringify({ candidates: [{ content: replies[sent.length - 1] }] })); };
  try {
    const ask = gemini({ key: 'k', model: 'm', sys: demoSystem(), onTool: (n) => used.push(n) });
    assert.equal(await ask('GPU?'), 'One GPU.');
    await ask('and?');
  } finally { global.fetch = real; }
  assert.deepEqual(used, ['get_gpu']);
  assert.equal(sent[1].contents[1].parts[0].thoughtSignature, 'abc');
  assert.equal(sent[1].contents[2].parts[0].functionResponse.id, '1');
  assert.equal(sent[2].contents.length, 5);
});
