#!/usr/bin/env node
// Injects the ruleset (the body of skills/parco/SKILL.md) as session context.
// At session start it stays quiet when the instructions Claude Code loads already
// hold the parco block (written by install.js into AGENTS.md or CLAUDE.md), so the rules are not
// paid twice. Subagents always get the rules: some types skip project instructions.
// PARCO=off disables it. Never throws: a broken hook must not break a session.
const fs = require('fs');
const os = require('os');
const path = require('path');

const { hasBlock } = require('../install.js');
// The usual shim: a CLAUDE.md holding nothing but the import of the AGENTS.md beside
// it (headings aside). The hook does not try to read Markdown beyond that: imports in
// code, HTML or lists, or from outside the working folder, are not always followed,
// so any other CLAUDE.md counts as not importing, and the rules are injected.
const shim = text => {
  const lines = text.replace(/^\uFEFF/, '').split('\n').map(l => l.trim()).filter(l => l && !/^#+ /.test(l));
  return lines.length === 1 && /^@(\.\/)?AGENTS\.md$/.test(lines[0]);
};

function read(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { return null; }
}

// Claude Code's "Project instructions" setting: claude-md, claude-md-or-agents-md
// (the default: AGENTS.md only in a project with no CLAUDE.md), claude-md-and-agents-md
// or managed-only. Managed files win, then local, project and user settings. A value
// set by MDM, the registry, server-managed settings or --settings is not visible here.
function mode(cwd, home) {
  const files = [];
  for (const dir of ['/etc/claude-code', '/Library/Application Support/ClaudeCode',
    'C:\\Program Files\\ClaudeCode', 'C:\\ProgramData\\ClaudeCode']) {
    try {
      files.push(...fs.readdirSync(path.join(dir, 'managed-settings.d')).filter(f => f.endsWith('.json')).sort().reverse()
        .map(f => path.join(dir, 'managed-settings.d', f)));
    } catch (e) {}
    files.push(path.join(dir, 'managed-settings.json'));
  }
  files.push(path.join(cwd, '.claude', 'settings.local.json'), path.join(cwd, '.claude', 'settings.json'), path.join(home, 'settings.json'));
  for (const file of files) {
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
  const home = path.resolve(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'));
  const m = mode(cwd, home);
  if (m === 'managed-only') return false;
  const dirs = [];
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    dirs.push(dir);
    if (path.dirname(dir) === dir) break;
  }
  // The project's CLAUDE.md files, from the working folder up; ~/.claude is the user's,
  // not the project's. One anywhere above stops Claude Code reading any AGENTS.md, and
  // an AGENTS.md above the working folder is read (both checked on Claude Code 2.1.354).
  const claude = d => ({
    root: read(path.join(d, 'CLAUDE.md')),
    dot: path.join(d, '.claude') === home ? null : read(path.join(d, '.claude', 'CLAUDE.md')),
    local: read(path.join(d, 'CLAUDE.local.md')),
  });
  const found = dirs.map(claude);
  const all = found.flatMap(c => [c.root, c.dot, c.local]).filter(s => s !== null);
  if ([...all, read(path.join(home, 'CLAUDE.md'))].some(s => s !== null && hasBlock(s))) return true;
  const agentsRead = m === 'claude-md-and-agents-md' || (m === 'claude-md-or-agents-md' && all.length === 0);
  return dirs.some((d, i) => {
    const agents = read(path.join(d, 'AGENTS.md'));
    if (agents === null || !hasBlock(agents)) return false;
    return agentsRead || (i === 0 && found[0].root !== null && shim(found[0].root));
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
    const rules = skill.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').trim();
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
