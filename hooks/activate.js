#!/usr/bin/env node
// Injects the ruleset (the body of skills/parco/SKILL.md) as session context.
// At session start it stays quiet when the instructions Claude Code loads already
// hold the parco block (an AGENTS.md written by install.js), so the rules are not
// paid twice. Subagents always get the rules: some types skip project instructions.
// PARCO=off disables it. Never throws: a broken hook must not break a session.
const fs = require('fs');
const os = require('os');
const path = require('path');

const MARK = '<!-- parco:start -->';
const IMPORTS_AGENTS = /^@(\.\/)?AGENTS\.md\s*$/m;

function read(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { return null; }
}

// Claude Code's "Project instructions" setting: claude-md, claude-md-or-agents-md
// (the default: AGENTS.md only in a project with no CLAUDE.md), claude-md-and-agents-md
// or managed-only. Managed settings win, then local, project and user.
function mode(cwd, home) {
  for (const file of [
    '/etc/claude-code/managed-settings.json',
    '/Library/Application Support/ClaudeCode/managed-settings.json',
    'C:\\ProgramData\\ClaudeCode\\managed-settings.json',
    path.join(cwd, '.claude', 'settings.local.json'),
    path.join(cwd, '.claude', 'settings.json'),
    path.join(home, 'settings.json'),
  ]) {
    try {
      const value = JSON.parse(read(file)).projectInstructions;
      if (typeof value === 'string') return value;
    } catch (e) {}
  }
  return 'claude-md-or-agents-md';
}

// True only when the block is surely in what Claude Code loads. When in doubt it
// says no: paying the rules twice is better than losing them.
function blockLoaded(cwd) {
  const home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const m = mode(cwd, home);
  if (m === 'managed-only') return false;
  const dirs = [];
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    dirs.push(dir);
    if (path.dirname(dir) === dir) break;
  }
  const claude = dirs.flatMap(d => ['CLAUDE.md', path.join('.claude', 'CLAUDE.md'), 'CLAUDE.local.md']
    .map(f => read(path.join(d, f)))).filter(s => s !== null);
  const user = read(path.join(home, 'CLAUDE.md'));
  if ([...claude, user].some(s => s !== null && s.includes(MARK))) return true;
  const agentsRead = m === 'claude-md-and-agents-md' || (m === 'claude-md-or-agents-md' && claude.length === 0);
  return dirs.some(d => {
    const agents = read(path.join(d, 'AGENTS.md'));
    if (agents === null || !agents.includes(MARK)) return false;
    const own = ['CLAUDE.md', path.join('.claude', 'CLAUDE.md')].map(f => read(path.join(d, f))).filter(s => s !== null);
    return agentsRead || own.some(s => IMPORTS_AGENTS.test(s));
  });
}

function main(input) {
  try {
    if (process.env.PARCO === 'off') return;
    let p = {};
    try { p = JSON.parse(input); } catch (e) {}
    const event = process.argv[2] || p.hook_event_name || 'SessionStart';
    if (event === 'SessionStart' && blockLoaded(p.cwd || process.cwd())) return;
    const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'parco', 'SKILL.md'), 'utf8');
    const rules = skill.replace(/^---[\s\S]*?\n---\n/, '').trim();
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: event, additionalContext: rules },
    }));
  } catch (e) {}
}

if (process.stdin.isTTY) main('');
else {
  let input = '';
  process.stdin.on('data', c => { input += c; });
  process.stdin.on('end', () => main(input));
  process.stdin.on('error', () => main(''));
}
