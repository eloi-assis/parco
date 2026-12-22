const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { block } = require('../install.js');

const hook = path.join(__dirname, '..', 'hooks', 'activate.js');
const config = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-config-')); // no user CLAUDE.md or settings
const run = (cwd, event, configDir = config) => execFileSync('node', event ? [hook, event] : [hook], {
  input: JSON.stringify({ hook_event_name: event || 'SessionStart', cwd }),
  encoding: 'utf8',
  env: { ...process.env, CLAUDE_CONFIG_DIR: configDir, PARCO: '' },
});
const project = files => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-project-'));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
};
const injected = out => out !== '' && JSON.parse(out).hookSpecificOutput.additionalContext.includes('Spend tokens only');

test('rules are injected in a project without the block', () => {
  assert.ok(injected(run(project({ 'CLAUDE.md': '# Project\n' }))));
});

test('no second copy when Claude Code already loads the block', () => {
  assert.strictEqual(run(project({ 'AGENTS.md': block() })), ''); // no CLAUDE.md: AGENTS.md is read
  assert.strictEqual(run(project({ 'CLAUDE.md': `# Project\n\n${block()}` })), '');
  assert.strictEqual(run(project({ 'CLAUDE.md': '# Project\n@AGENTS.md\n', 'AGENTS.md': block() })), '');
  assert.strictEqual(run(project({ 'CLAUDE.md': '\uFEFF@./AGENTS.md\r\n', 'AGENTS.md': block() })), '');
  // An AGENTS.md above the working folder is read when no CLAUDE.md exists anywhere.
  const above = project({ 'AGENTS.md': block() });
  fs.mkdirSync(path.join(above, 'sub'));
  assert.strictEqual(run(path.join(above, 'sub')), '');
  assert.strictEqual(run(project({ 'AGENTS.md': block(), '.claude/settings.json': '{"projectInstructions":"claude-md-and-agents-md"}', 'CLAUDE.md': '' })), '');
});

test('when Claude Code would not read that AGENTS.md, the rules are injected', () => {
  assert.ok(injected(run(project({ 'CLAUDE.md': '# Project\n', 'AGENTS.md': block() }))));
  assert.ok(injected(run(project({ 'AGENTS.md': block(), '.claude/settings.json': '{"projectInstructions":"claude-md"}' }))));
  // .claude/CLAUDE.md imports relative to itself: @AGENTS.md there is .claude/AGENTS.md.
  assert.ok(injected(run(project({ '.claude/CLAUDE.md': '# P\n@AGENTS.md\n', 'AGENTS.md': block() }))));
  // Only the bare shim counts as an import: in code, HTML or lists Claude Code may not follow it.
  assert.ok(injected(run(project({ 'CLAUDE.md': '# P\n```\n@AGENTS.md\n```\n', 'AGENTS.md': block() }))));
  assert.ok(injected(run(project({ 'CLAUDE.md': '# P\n\n<!--\n@AGENTS.md\n-->\n', 'AGENTS.md': block() }))));
  assert.ok(injected(run(project({ 'CLAUDE.md': '# P\nUse pnpm.\n\n@AGENTS.md\n', 'AGENTS.md': block() }))));
  // An import from a folder above the working one may be skipped as external.
  const repo = project({ 'CLAUDE.md': '@AGENTS.md\n', 'AGENTS.md': block() });
  fs.mkdirSync(path.join(repo, 'packages', 'web'), { recursive: true });
  assert.ok(injected(run(path.join(repo, 'packages', 'web'))));
});

test('a file that only mentions the markers does not count as the block', () => {
  assert.ok(injected(run(project({ 'CLAUDE.md': '# P\nparco writes between `<!-- parco:start -->` and `<!-- parco:end -->`.\n' }))));
  assert.ok(injected(run(project({ 'CLAUDE.md': '# P\n\n    <!-- parco:start -->\n    rules\n    <!-- parco:end -->\n' }))));
});

test('the user CLAUDE.md is not a project CLAUDE.md', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'parco-home-'));
  fs.mkdirSync(path.join(home, '.claude'));
  fs.writeFileSync(path.join(home, '.claude', 'CLAUDE.md'), '# Mine\n');
  fs.mkdirSync(path.join(home, 'proj'));
  fs.writeFileSync(path.join(home, 'proj', 'AGENTS.md'), block());
  assert.strictEqual(run(path.join(home, 'proj'), undefined, path.join(home, '.claude')), '');
});

test('subagents always get the rules', () => {
  // Some subagent types start without the project's instructions.
  assert.ok(injected(run(project({ 'AGENTS.md': block() }), 'SubagentStart')));
});
