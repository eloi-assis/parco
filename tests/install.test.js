const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { block, apply, START, END } = require('../install.js');

const root = path.join(__dirname, '..');
const install = (...args) => execFileSync('node', [path.join(root, 'install.js'), ...args], { encoding: 'utf8' });

test('AGENTS.md opens with the installed block of the skill body', () => {
  // After editing skills/parco/SKILL.md, run `node install.js` here. Text after the block is the project's own.
  const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
  assert.ok(agents.startsWith(block()));
  assert.strictEqual(apply(agents, false), null);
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
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), `${own}\n${START}\n## Parco\nold rules\n${END}\nMore project text.\n`);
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

test('markers that are not the block are left alone or refused, never taken for it', () => {
  // Quoted inline or indented: not at the margin, so not markers.
  const own = `# Project\n\nparco writes between \`${START}\` and \`${END}\`.\n\n    ${START}\n    rules\n    ${END}\n\n## Build\nUse pnpm.\n`;
  const once = apply(own, false);
  assert.strictEqual(once, `${own}\n${block()}`);
  assert.strictEqual(apply(once, false), null);
  assert.strictEqual(apply(once, true), own);
  // At the margin but not a parco block (a fenced example): refused, nothing written.
  assert.throws(() => apply(`# P\n\n\`\`\`\n${START}\n\`\`\`\n`, false), /not followed by "## Parco"/);
  assert.throws(() => apply(`# P\n${END}\n`, false), /without/);
  // Markdown that looks like an open fence is no reason to refuse.
  const fence = '# Notes\n\n```sh``` blocks need a language.\n\n```\nunclosed\n';
  assert.strictEqual(apply(apply(fence, false), false), null);
  assert.strictEqual(apply(apply(fence, false), true), fence);
});

test('a byte order mark does not hide the block', () => {
  const own = '\uFEFF# P\n';
  const once = apply(own, false);
  assert.strictEqual(apply(once, false), null);
  assert.strictEqual(apply(once, true), own);
  assert.strictEqual(apply(`\uFEFF${block()}`, false), null);
  assert.strictEqual(apply(`\uFEFF${block()}`, true), '');
});

test('a CRLF file keeps its line endings', () => {
  const own = '# P\r\n\r\nText.\r\n';
  const once = apply(own, false);
  assert.strictEqual(once, `${own}\r\n${block().replace(/\n/g, '\r\n')}`);
  assert.strictEqual(apply(once, true), own);
});

test('a broken block, a path outside the project or a symbolic link is refused', () => {
  assert.throws(() => apply(`${START}\n## Parco\nno end\n`, false), /without/);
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
