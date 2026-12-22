const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { scrub, trim, LIMIT } = require('../hooks/trim-output.js');

const hook = path.join(__dirname, '..', 'hooks', 'trim-output.js');
const run = payload => execFileSync('node', [hook], { input: JSON.stringify(payload), encoding: 'utf8' });
const bash = stdout => ({ tool_name: 'Bash', session_id: 's1', tool_use_id: 't1', tool_response: { stdout, stderr: '', interrupted: false } });

test('small output is untouched', () => {
  assert.strictEqual(run(bash('ok\n')), '');
});

test('scrub is lossless apart from colour and repeats', () => {
  assert.strictEqual(scrub('\x1b[31ma\x1b[0m\nb\nb\nb\nc'), 'a\nb\n[previous line repeated 2 more times]\nc');
});

test('a buried error survives and the original is saved', () => {
  const lines = Array.from({ length: 3000 }, (_, i) => `line ${i} of ordinary build output`);
  lines[1500] = 'src/app.ts(12,3): error TS2304: Cannot find name foo';
  const out = JSON.parse(run(bash(lines.join('\n')))).hookSpecificOutput.updatedToolOutput;
  assert.ok(out.stdout.length < LIMIT);
  assert.ok(out.stdout.includes('error TS2304'));
  assert.strictEqual(out.interrupted, false); // response shape kept
  const saved = out.stdout.match(/saved to: (\S+) \(/)[1];
  assert.strictEqual(fs.readFileSync(saved, 'utf8'), lines.join('\n'));
});

test('other tools and unknown shapes are never touched', () => {
  const big = 'x\n'.repeat(20000);
  assert.strictEqual(run({ tool_name: 'Read', tool_response: { stdout: big } }), '');
  assert.strictEqual(run({ tool_name: 'Bash', tool_response: big }), '');
});

test('no rewrite when it would not save at least 10%', () => {
  assert.strictEqual(trim('a'.repeat(LIMIT * 2), '/tmp/x'), null);
});

test('AGENTS.md matches the skill body', () => {
  const root = path.join(__dirname, '..');
  const body = fs.readFileSync(path.join(root, 'skills/parco/SKILL.md'), 'utf8').replace(/^---[\s\S]*?\n---\n/, '').trim();
  assert.strictEqual(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8').trim(), body);
});

test('the trim marker matches what the painel mod looks for', () => {
  // painel/hooks/register.tsx recognises a trimmed output by its last line; a change to the
  // marker in hooks/trim-output.js must be made there too, or the painel stops noticing cuts.
  const source = fs.readFileSync(path.join(__dirname, '..', 'painel', 'hooks', 'register.tsx'), 'utf8');
  const literal = source.match(/^const MARCA = \/(.+)\/([a-z]*)$/m);
  assert.ok(literal, 'MARCA not found in painel/hooks/register.tsx');
  const marca = new RegExp(literal[1], literal[2]);
  const saved = '/tmp/parco/a session/t (1).log';
  const out = trim(Array.from({ length: 3000 }, (_, i) => `line ${i} of ordinary build output`).join('\n'), saved);
  assert.ok(out.lossy);
  const last = out.result.slice(out.result.lastIndexOf('\n') + 1);
  assert.strictEqual(marca.exec(last)?.[1], saved);
});
