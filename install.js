#!/usr/bin/env node
// Puts the parco rules into a project's instruction file for agents that read
// AGENTS.md (Codex, Cursor, Copilot, Antigravity, OpenCode and others), as one
// block between two marker lines. Only the block is ever written: the rest of the
// file stays byte for byte, and running it again only refreshes the block. --remove
// takes the block out and leaves one line break at the end of the file.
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
  const skill = fs.readFileSync(path.join(__dirname, 'skills', 'parco', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  const body = skill.replace(/^---\n[\s\S]*?\n---\n/, '').trim().replace(/^(#+) /gm, '#$1 ');
  return `${START}\n${body}\n${END}\n`;
}

// Where the block is: from the start of its first line to the end of its last,
// line break included. A marker counts only alone on its line, at the margin, and
// the start marker only when "## Parco" follows it, so text that quotes or shows the
// markers is not taken for the block. Anything that looks half like one is refused:
// the file is then fixed by hand, and no text of the user's is ever dropped.
function locate(text) {
  const lines = text.replace(/^\uFEFF/, '').split('\n').map(l => l.replace(/\r$/, ''));
  const offset = text.startsWith('\uFEFF') ? 1 : 0;
  let start = -1, at = offset;
  for (let i = 0; i < lines.length; i++) {
    const next = Math.min(at + lines[i].length + (text[at + lines[i].length] === '\r' ? 2 : 1), text.length);
    if (lines[i] === START) {
      if (start >= 0) throw new Error(`two ${START} lines without ${END} between them: fix the file by hand`);
      if (lines[i + 1] !== '## Parco') throw new Error(`${START} is not followed by "## Parco": fix the file by hand`);
      start = at;
    } else if (lines[i] === END) {
      if (start < 0) throw new Error(`${END} without ${START} before it: fix the file by hand`);
      return { start, end: next };
    }
    at = next;
  }
  if (start >= 0) throw new Error(`${START} without ${END}: fix the file by hand`);
  return null;
}

// True when the text holds a whole parco block. Never throws.
function hasBlock(text) {
  try { return locate(text) !== null; } catch (e) { return false; }
}

// The new text of a file (null when nothing changes, '' when the file should go).
function apply(old, remove) {
  const eol = old !== null && old.includes('\r\n') ? '\r\n' : '\n';
  const fresh = block().replace(/\n/g, eol);
  const at = old === null ? null : locate(old);
  let text;
  if (!at) {
    if (remove) return null;
    const sep = /\n[ \t]*\r?\n$/.test(old || '') ? '' : (old || '').endsWith('\n') ? eol : eol + eol;
    text = old === null || old.trim() === '' ? fresh : old + sep + fresh;
  } else if (!remove) {
    text = old.slice(0, at.start) + fresh + old.slice(at.end);
  } else {
    const before = old.slice(0, at.start), after = old.slice(at.end);
    text = after ? before + after : before.trim() ? before.replace(/(\r?\n)+$/, '') + eol : '';
  }
  return text === old ? null : text;
}

// The file to write, refusing anything that would land outside the project:
// absolute paths, "..", and symbolic links on the way (they could point anywhere).
function target(dir, name) {
  if (!name || path.isAbsolute(name) || name.split(/[\\/]/).includes('..') || (path.sep === '/' && name.includes('\\'))) {
    throw new Error(`--file must be a relative path inside the project, with / between folders: ${name}`);
  }
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error(`no such project folder: ${dir}`);
  const root = fs.realpathSync(dir);
  let p = root;
  for (const part of name.split(/[\\/]/).filter(Boolean)) {
    p = path.join(p, part);
    let st;
    try { st = fs.lstatSync(p); } catch (e) { if (e.code === 'ENOENT') break; throw e; }
    if (st.isSymbolicLink()) throw new Error(`${path.join(dir, name)} goes through a symbolic link (${p}); edit the real file by hand`);
  }
  return path.join(root, name);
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
    const file = target(dir, name);
    let old = null;
    try { old = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const text = apply(old, remove);
    if (text === null) { console.log(`${file}: ${remove ? 'no parco block' : 'up to date'}`); continue; }
    if (text === '') { fs.unlinkSync(file); console.log(`${file}: removed (it held only the parco block)`); continue; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    console.log(`${file}: ${remove ? 'block removed' : old === null ? 'created' : 'block written'}`);
    if (!remove && old === null && path.basename(name) === 'AGENTS.md' && fs.existsSync(path.join(path.dirname(file), 'CLAUDE.md'))) {
      console.log(`  note: this folder has a CLAUDE.md. OpenCode reads AGENTS.md instead of it from now on, and Claude Code by default still reads only CLAUDE.md. If either matters, undo with --remove and use --file CLAUDE.md.`);
    }
  }
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`parco install: ${e.message}`); process.exit(1); }
}
module.exports = { block, locate, hasBlock, apply, START, END };
