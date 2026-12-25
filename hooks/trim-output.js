#!/usr/bin/env node
// PostToolUse hook for Bash: keeps oversized command output out of the context.
// Deterministic, no network, no model. The full output is always saved to a file
// whose path is printed, so nothing is lost. Bash only: Read/Edit/Write output
// must stay exact, because edits match against it.
//
// Claude Code itself saves outputs above about 30,000 characters to a file in its
// tool-results folder and hands the hook only a preview. Then the hook trims that
// full file instead, points its marker at it and saves no copy of its own.
// Commands that fail never reach this hook: they go to PostToolUseFailure, which
// cannot replace the output.
//
// Env: PARCO=off or PARCO_TRIM=0 disables; PARCO_TRIM_CHARS sets the threshold.
const fs = require('fs');
const os = require('os');
const path = require('path');

const LIMIT = parseInt(process.env.PARCO_TRIM_CHARS, 10) || 12000;
const HEAD = 30, TAIL = 80, MAX_SALVAGE = 60, CONTEXT = 2;
const MAX_PERSISTED = 64 * 1024 * 1024; // larger saved outputs are left as Claude Code shows them
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
// Lines that look like problems. Strong ones are kept first; weak ones fill what is left.
const STRONG = /error|fail|fatal|panic|exception|traceback|denied|assert|✗|✖/i;
const WEAK = /not found|cannot|warn|undefined/i;

// Lossless: drop colour codes, fold runs of identical lines.
function scrub(text) {
  const out = [];
  let run = 0;
  for (const line of text.replace(ANSI, '').split('\n')) {
    if (out.length && line === out[out.length - 1]) { run++; continue; }
    if (run) out.push(`[previous line repeated ${run} more times]`);
    run = 0;
    out.push(line);
  }
  if (run) out.push(`[previous line repeated ${run} more times]`);
  return out.join('\n');
}

// Lossy, used only above LIMIT: head + problem lines with context + tail.
// `total` is the line count of the output as received, before scrub folded repeats: the marker reports it.
function elide(text, savedTo, total) {
  const lines = text.split('\n');
  if (lines.length <= HEAD + TAIL) return null; // few very long lines: leave as is
  const strong = [], weak = [];
  for (let i = HEAD; i < lines.length - TAIL; i++) {
    if (STRONG.test(lines[i])) strong.push(i);
    else if (WEAK.test(lines[i])) weak.push(i);
  }
  const problems = strong.length + weak.length;
  const keep = new Set();
  for (const i of [...strong, ...weak].slice(0, MAX_SALVAGE)) {
    for (let j = Math.max(HEAD, i - CONTEXT); j <= Math.min(lines.length - TAIL - 1, i + CONTEXT); j++) keep.add(j);
  }
  const middle = [];
  let last = HEAD - 1;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (i > last + 1) middle.push(`[... ${i - last - 1} lines omitted ...]`);
    middle.push(lines[i]);
    last = i;
  }
  const rest = lines.length - TAIL - 1 - last;
  if (rest > 0) middle.push(`[... ${rest} lines omitted ...]`);
  return [
    ...lines.slice(0, HEAD), ...middle, ...lines.slice(-TAIL),
    `[parco: output trimmed from ${total} lines; ${problems > MAX_SALVAGE
      ? `only ${MAX_SALVAGE} of the ${problems} lines that look like problems were kept, errors first`
      : 'lines that look like problems were kept'}. Output as received saved to: ${savedTo} (read it with Grep or a ranged Read if anything seems missing).]`,
  ].join('\n');
}

function trim(text, savedTo) {
  const scrubbed = scrub(text);
  const result = scrubbed.length > LIMIT ? (elide(scrubbed, savedTo, text.split('\n').length) || scrubbed) : scrubbed;
  return result.length < text.length * 0.9 ? { result, lossy: result !== scrubbed } : null;
}

// The full output Claude Code saved, or null when it cannot be read safely.
function persisted(r) {
  const file = r.persistedOutputPath;
  if (!path.isAbsolute(file) || !file.split(path.sep).includes('tool-results')) return null;
  const st = fs.statSync(file);
  if (!st.isFile() || st.size > MAX_PERSISTED) return null;
  if (typeof r.persistedOutputSize === 'number' && r.persistedOutputSize !== st.size) return null;
  return fs.readFileSync(file, 'utf8').replace(/\n$/, ''); // stdout as shown has no final newline
}

function reply(output) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', updatedToolOutput: output } }));
}

function main() {
  let input = '';
  process.stdin.on('data', c => { input += c; });
  process.stdin.on('end', () => {
    try {
      if (process.env.PARCO === 'off' || process.env.PARCO_TRIM === '0') return;
      const p = JSON.parse(input);
      const r = p.tool_response;
      // Only the known Bash shape. Anything else is left untouched.
      if (p.tool_name !== 'Bash' || !r || typeof r.stdout !== 'string') return;
      if (typeof r.persistedOutputPath === 'string') {
        // stdout is only a preview: never trim it, or the marker would point at a partial copy.
        const full = persisted(r);
        if (full === null) return;
        // stderr holds only Claude Code's own notes (such as a cwd reset) that the file lacks.
        const t = trim(r.stderr ? `${full}\n${r.stderr}` : full, r.persistedOutputPath);
        // Very long lines can leave more than Claude Code's preview would: keep the preview.
        if (!t || t.result.length > 2 * LIMIT) return;
        // The command's stderr is in the saved file with its stdout (checked on Claude Code
        // 2.1.354). The fields that made Claude Code show a preview go.
        const { persistedOutputPath, persistedOutputSize, stdoutHoldsOutputEnd, ...rest } = r;
        reply({ ...rest, stdout: t.result, stderr: '' });
        return;
      }
      const text = r.stderr ? `${r.stdout}\n${r.stderr}` : r.stdout;
      if (text.length <= LIMIT) return;
      const dir = path.join(os.tmpdir(), 'parco', String(p.session_id || 'session').replace(/[^\w-]/g, ''));
      const file = path.join(dir, `${String(p.tool_use_id || Date.now()).replace(/[^\w-]/g, '')}.log`);
      const t = trim(text, file);
      if (!t) return;
      if (t.lossy) { // save the original before anything is dropped; no file, no trim
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        fs.writeFileSync(file, text, { mode: 0o600 });
      }
      reply({ ...r, stdout: t.result, stderr: '' });
    } catch (e) {} // silent: the original output stays
  });
}

if (require.main === module) main();
module.exports = { scrub, elide, trim, LIMIT };
