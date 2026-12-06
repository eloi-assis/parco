const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { refusal, buildPrompt, badCitations } = require('../skills/parco-helper/ask.js');

const script = path.join(__dirname, '..', 'skills', 'parco-helper', 'ask.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-test-'));
const src = path.join(dir, 'app.js');
fs.writeFileSync(src, 'const a = 1;\nfunction pay() {}\n');
fs.writeFileSync(path.join(dir, '.env'), 'KEY=x');

test('secrets, .git and missing files are refused', () => {
  assert.ok(refusal(path.join(dir, '.env')));
  assert.ok(refusal('repo/.git/config'));
  assert.ok(refusal('deploy/server.pem'));
  assert.ok(refusal(path.join(dir, 'nope.js')));
  assert.strictEqual(refusal(src), null);
});

test('prompt numbers every line', () => {
  assert.ok(buildPrompt('where is pay?', [src]).includes('2: function pay() {}'));
});

test('citations outside the sent files are flagged', () => {
  assert.deepStrictEqual(badCitations(`${src}:2 ok, ${src}:99 and other.js:1`, [src]), [`${src}:99`, 'other.js:1']);
});

test('dry run sends nothing; a real run saves the answer', () => {
  const dry = execFileSync('node', [script, '--dry-run', '--cmd', 'exit 1', '--question', 'q', src, path.join(dir, '.env')], { encoding: 'utf8' });
  assert.match(dry, /refused: .*\.env/);
  assert.match(dry, /to send: 1 files/);
  const out = path.join(dir, 'answer.md');
  const run = execFileSync('node', [script, '--cmd', `cat >/dev/null; echo "pay is at ${src}:2"`, '--out', out, '--question', 'q', src], { encoding: 'utf8' });
  assert.match(run, /answer saved to/);
  assert.doesNotMatch(run, /WARNING/);
  assert.ok(fs.readFileSync(out, 'utf8').includes(':2'));
});
