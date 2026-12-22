const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { block, apply, START, END } = require('../install.js');

const root = path.join(__dirname, '..');
const install = (...args) => execFileSync('node', [path.join(root, 'install.js'), ...args], { encoding: 'utf8' });

test('AGENTS.md is the installed block of the skill body', () => {
  // After editing skills/parco/SKILL.md, run `node install.js` here.
  assert.strictEqual(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), block());
  const body = fs.readFileSync(path.join(root, 'skills/parco/SKILL.md'), 'utf8').replace(/^---[\s\S]*?\n---\n/, '').trim();
  assert.strictEqual(block().replace(/^#(#+) /gm, '$1 '), `${START}\n${body}\n${END}\n`);
});

test('install touches only the block, and twice is the same as once', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-install-'));
  const own = '# Project\n\nUse pnpm. Never touch `legacy/`.\n';
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), own);
  install(dir);
  const once = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
  assert.ok(once.startsWith(own) && once.endsWith(block()));
  assert.match(install(dir), /up to date/);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'), once);
  // An older block is replaced in place; text after it stays.
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), `${own}\n${START}\nold rules\n${END}\nMore project text.\n`);
  install(dir);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'), `${own}\n${block()}More project text.\n`);
  install(dir, '--remove');
  assert.strictEqual(fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'), `${own}\nMore project text.\n`);
});

test('a file holding only the block is created and removed whole', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-install-'));
  install(dir, '--file', 'GEMINI.md');
  assert.strictEqual(fs.readFileSync(path.join(dir, 'GEMINI.md'), 'utf8'), block());
  install(dir, '--file', 'GEMINI.md', '--remove');
  assert.ok(!fs.existsSync(path.join(dir, 'GEMINI.md')));
});

test('markers quoted in text or inside a code fence are not the block', () => {
  const own = `# Project\n\nparco writes between \`${START}\` and \`${END}\`.\n\n\`\`\`\n${START}\n\`\`\`\n\n## Build\nUse pnpm.\n`;
  const once = apply(own, false);
  assert.strictEqual(once, `${own}\n${block()}`);
  assert.strictEqual(apply(once, false), null);
  assert.strictEqual(apply(once, true), own);
});

test('fences are read as CommonMark reads them', () => {
  // A backtick line with a backtick after the run opens no fence; install stays idempotent.
  const span = '# Notes\n\n```sh``` blocks need a language.\n';
  assert.strictEqual(apply(apply(span, false), false), null);
  assert.strictEqual(apply(apply(span, false), true), span);
  // A longer run closes a fence; an indented example of the markers is not the block.
  const shown = `# P\n\n\`\`\`\n${START}\n\`\`\`\`\n\n    ${START}\n    rules\n    ${END}\n`;
  assert.strictEqual(apply(shown, true), null);
  assert.strictEqual(apply(apply(shown, false), false), null);
  assert.strictEqual(apply(apply(shown, false), true), shown);
  // A file that ends inside an open fence is refused instead of hiding the block in it.
  assert.throws(() => apply('# P\n```\nunclosed\n', false), /open code fence/);
});

test('a CRLF file keeps its line endings', () => {
  const own = '# P\r\n\r\nText.\r\n';
  const once = apply(own, false);
  assert.strictEqual(once, `${own}\r\n${block().replace(/\n/g, '\r\n')}`);
  assert.strictEqual(apply(once, true), own);
});

test('a broken block, a path outside the project or a symbolic link is refused', () => {
  assert.throws(() => apply(`${START}\nno end\n`, false), /without/);
  const refused = (...args) => {
    try { install(...args); } catch (e) { return e.stderr; }
    assert.fail('not refused');
  };
  assert.match(refused(os.tmpdir(), '--file', '../x.md'), /inside the project/);
  assert.match(refused(path.join(os.tmpdir(), 'parco-no-such-folder')), /no such project folder/);
  if (path.sep === '/') assert.match(refused(os.tmpdir(), '--file', 'docs\\AGENTS.md'), /with \/ between folders/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-install-'));
  fs.mkdirSync(path.join(dir, 'proj'));
  fs.writeFileSync(path.join(dir, 'outside'), 'keep me\n');
  fs.symlinkSync(path.join(dir, 'outside'), path.join(dir, 'proj', 'AGENTS.md'));
  fs.symlinkSync(dir, path.join(dir, 'proj', 'docs'));
  assert.match(refused(path.join(dir, 'proj')), /symbolic link/);
  assert.match(refused(path.join(dir, 'proj'), '--file', 'docs/AGENTS.md'), /symbolic link/);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'outside'), 'utf8'), 'keep me\n');
  assert.ok(!fs.existsSync(path.join(dir, 'AGENTS.md')));
});
