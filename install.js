#!/usr/bin/env node
// Puts the parco rules into a project's instruction file for agents that read
// AGENTS.md (Codex, Cursor, Copilot, Antigravity, OpenCode and others), as one
// block between two markers. Only the block is ever written: the rest of the file
// stays byte for byte, and running it again only refreshes the block.
//
//   node install.js [project dir] [--file NAME]... [--remove]
//
// Default file: AGENTS.md. Gemini CLI: --file GEMINI.md. No network, no deps.
const fs = require('fs');
const path = require('path');

const START = '<!-- parco:start -->';
const END = '<!-- parco:end -->';

// The body of skills/parco/SKILL.md with its headings one level down, under "## Parco".
function block() {
  const skill = fs.readFileSync(path.join(__dirname, 'skills', 'parco', 'SKILL.md'), 'utf8');
  const body = skill.replace(/^---[\s\S]*?\n---\n/, '').trim().replace(/^(#+) /gm, '#$1 ');
  return `${START}\n${body}\n${END}\n`;
}

// The new text of a file, or null when it is already up to date.
function apply(old, remove) {
  const start = old === null ? -1 : old.indexOf(START);
  const end = start < 0 ? -1 : old.indexOf(END, start);
  if (start >= 0 && end < 0) throw new Error(`${START} without ${END}: fix the file by hand`);
  let text;
  if (start < 0) {
    if (remove) return null;
    text = old === null || old.trim() === '' ? block() : `${old.replace(/\n*$/, '')}\n\n${block()}`;
  } else {
    let after = old.slice(end + END.length).replace(/^\n/, '');
    let before = old.slice(0, start);
    if (remove) {
      before = before.replace(/\n+$/, after ? '\n\n' : '\n');
      if (!after && before.trim() === '') before = '';
    }
    text = before + (remove ? '' : block()) + after;
  }
  return text === old ? null : text;
}

function main(argv) {
  const files = [];
  let dir = '.', remove = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--file') files.push(argv[++i]);
    else if (argv[i] === '--remove') remove = true;
    else if (argv[i] === '-h' || argv[i] === '--help') return console.log('node install.js [project dir] [--file NAME]... [--remove]');
    else dir = argv[i];
  }
  if (!files.length) files.push('AGENTS.md');
  for (const name of files) {
    if (!name || path.isAbsolute(name) || name.split(/[\\/]/).includes('..')) throw new Error(`--file must be a path inside the project: ${name}`);
    const file = path.join(dir, name);
    let old = null;
    try { old = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const text = apply(old, remove);
    if (text === null) { console.log(`${file}: ${remove ? 'no parco block' : 'up to date'}`); continue; }
    if (text === '') { fs.unlinkSync(file); console.log(`${file}: removed (it held only the parco block)`); continue; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    console.log(`${file}: ${remove ? 'block removed' : old === null ? 'created' : 'block written'}`);
    if (!remove && old === null && path.basename(name) === 'AGENTS.md' && fs.existsSync(path.join(path.dirname(file), 'CLAUDE.md'))) {
      console.log(`  note: ${path.dirname(file)} has a CLAUDE.md. OpenCode reads AGENTS.md instead of it from now on, and Claude Code by default still reads only CLAUDE.md. If either matters, remove this and use --file CLAUDE.md.`);
    }
  }
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`parco install: ${e.message}`); process.exit(1); }
}
module.exports = { block, apply, START, END };
