'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { measure, compare } = require('../skills/parco-measure/measure.js');

const asst = (id, usage, blocks, ts) => JSON.stringify({ type: 'assistant', timestamp: ts,
  message: { id, model: 'm', usage, content: blocks } });
const usage = (input, read, write, out) => ({ input_tokens: input, cache_read_input_tokens: read,
  cache_creation_input_tokens: write, cache_creation: { ephemeral_1h_input_tokens: write }, output_tokens: out });

function transcript(extraTrips) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-measure-'));
  const f = path.join(dir, 's.jsonl');
  const rows = [
    JSON.stringify({ type: 'user', timestamp: '2026-01-01T00:00:00Z', message: { content: 'do it' } }),
    // one request written as two lines (one per content block): must count once
    asst('a', usage(10, 0, 1000, 50), [{ type: 'text', text: 'x' }], '2026-01-01T00:00:10Z'),
    asst('a', usage(10, 0, 1000, 50), [{ type: 'tool_use', name: 'Bash' }], '2026-01-01T00:00:11Z'),
    JSON.stringify({ type: 'user', timestamp: '2026-01-01T00:00:20Z', message: { content: [{ type: 'tool_result', content: 'abcde' }] } }),
    asst('b', usage(5, 1000, 100, 20), [{ type: 'text', text: 'done' }], '2026-01-01T00:01:00Z'),
    '{"type":"assistant","message":{"id":"half', // a line still being written
  ];
  for (let i = 0; i < extraTrips; i++) rows.push(asst('x' + i, usage(1, 1100, 0, 5), [], '2026-01-01T00:02:00Z'));
  rows.push(JSON.stringify({ type: 'cost-state', totalCostUSD: 0.5 + extraTrips }));
  fs.writeFileSync(f, rows.join('\n') + '\n');
  fs.mkdirSync(path.join(dir, 's', 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(dir, 's', 'subagents', 'agent-1.jsonl'), asst('s1', usage(2, 0, 300, 7), [], '2026-01-01T00:00:30Z') + '\n');
  return f;
}

test('counts each request once, includes subagents, reads the recorded cost', () => {
  const m = measure(transcript(0));
  assert.strictEqual(m.requests, 3);
  assert.strictEqual(m.subRequests, 1);
  assert.strictEqual(m.toolCalls, 1);
  assert.strictEqual(m.prompts, 1);
  assert.strictEqual(m.toolResultChars, 5);
  assert.deepStrictEqual([m.tokens.input, m.tokens.cacheRead, m.tokens.cacheWrite1h, m.tokens.output], [17, 1000, 1400, 77]);
  assert.strictEqual(m.units, Math.round(17 + 100 + 2800 + 385));
  assert.strictEqual(m.recordedUSD, 0.5);
  assert.strictEqual(m.minutes, 1);
});

test('compare reports the change in cost and trips and warns on single runs', () => {
  const out = compare({ off: [measure(transcript(0))], on: [measure(transcript(2))] });
  assert.match(out, /on vs off: cost 400\.0%, trips 66\.7%/);
  assert.match(out, /Fewer than two runs/);
  assert.match(out, /does not know whether the job succeeded/);
});
