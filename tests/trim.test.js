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

test('an output Claude Code already saved is trimmed from its full file', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'parco-test-'));
  fs.mkdirSync(path.join(dir, 'tool-results'));
  const lines = Array.from({ length: 6000 }, (_, i) => `line ${i} of ordinary build output`);
  lines[4000] = 'src/app.ts(12,3): error TS2304: Cannot find name foo';
  const file = path.join(dir, 'tool-results', 'b1.txt');
  fs.writeFileSync(file, lines.join('\n') + '\n');
  const size = fs.statSync(file).size;
  const payload = { ...bash(lines.slice(0, 100).join('\n')), tool_use_id: 't-persisted' };
  payload.tool_response = { ...payload.tool_response, stderr: 'npm WARN deprecated foo', persistedOutputPath: file, persistedOutputSize: size, stdoutHoldsOutputEnd: false };
  const out = JSON.parse(run(payload)).hookSpecificOutput.updatedToolOutput;
  assert.ok(out.stdout.includes('error TS2304')); // from past the preview
  assert.ok(out.stdout.includes('output trimmed from 6001 lines'));
  assert.ok(out.stdout.includes('npm WARN deprecated foo')); // Claude Code's own note in stderr is kept
  assert.ok(out.stdout.endsWith(`saved to: ${file} (read it with Grep or a ranged Read if anything seems missing).]`));
  assert.strictEqual(out.persistedOutputPath, undefined);
  assert.strictEqual(out.stderr, ''); // moved into stdout, before the marker
  assert.strictEqual(out.stdoutHoldsOutputEnd, undefined);
  assert.ok(!fs.existsSync(path.join(require('os').tmpdir(), 'parco', 's1', 't-persisted.log'))); // no copy of its own
  // A file that is not what Claude Code described is left alone.
  assert.strictEqual(run({ ...payload, tool_response: { ...payload.tool_response, persistedOutputSize: size + 1 } }), '');
  const outside = path.join(dir, 'b1.txt');
  fs.copyFileSync(file, outside);
  assert.strictEqual(run({ ...payload, tool_response: { ...payload.tool_response, persistedOutputPath: outside } }), '');
  assert.strictEqual(run({ ...payload, tool_response: { ...payload.tool_response, persistedOutputPath: path.join(dir, 'tool-results', 'gone.txt') } }), '');
});

test('errors come before warnings, and the marker says when problem lines were left out', () => {
  const lines = Array.from({ length: 5000 }, (_, i) => `line ${i} of ordinary build output`);
  for (let i = 1000; i < 1500; i++) lines[i] = `warning W${i}: deprecated call`;
  lines[4500] = 'error E1: the real failure';
  const out = trim(lines.join('\n'), '/tmp/x.log');
  assert.ok(out.result.includes('error E1: the real failure'));
  assert.match(out.result, /only 60 of the 501 lines that look like problems were kept, errors first/);
  const source = fs.readFileSync(path.join(__dirname, '..', 'painel', 'hooks', 'register.tsx'), 'utf8');
  const literal = source.match(/^const MARCA = \/(.+)\/([a-z]*)$/m);
  assert.strictEqual(new RegExp(literal[1], literal[2]).exec(out.result.slice(out.result.lastIndexOf('\n') + 1))?.[1], '/tmp/x.log');
});

test('a saved output that would stay over twice the limit keeps Claude Code\'s preview', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'parco-test-'));
  fs.mkdirSync(path.join(dir, 'tool-results'));
  const file = path.join(dir, 'tool-results', 'long.txt');
  fs.writeFileSync(file, Array.from({ length: 600 }, (_, i) => `${i} ${'x'.repeat(250)}`).join('\n'));
  const payload = bash('preview');
  payload.tool_response = { ...payload.tool_response, persistedOutputPath: file, persistedOutputSize: fs.statSync(file).size };
  assert.strictEqual(run(payload), '');
  // Without a saved file the only other choice is the whole output, so it is still trimmed.
  assert.ok(trim(fs.readFileSync(file, 'utf8'), '/tmp/x').lossy);
});

test('the marker counts the lines as received, repeats included', () => {
  // The painel draws "kept of original" from this number, so folded repeats must not shrink it.
  const distinct = n => Array.from({ length: n }, (_, i) => `step ${i} of a long ${'build '.repeat(10)}log`);
  const text = [...distinct(200), ...Array(3000).fill('waiting for build...'), ...distinct(200)].join('\n');
  const out = trim(text, '/tmp/x.log');
  assert.ok(out.lossy);
  assert.match(out.result.slice(out.result.lastIndexOf('\n') + 1), /^\[parco: output trimmed from 3400 lines;/);
});

test('the skill body stays under 3,200 characters', () => {
  // Every character of it is paid in every session (sentinel/PROMPT.md, step 3).
  const body = fs.readFileSync(path.join(__dirname, '..', 'skills/parco/SKILL.md'), 'utf8').replace(/^---[\s\S]*?\n---\n/, '').trim();
  assert.ok(body.length < 3200, `${body.length} characters`);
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
