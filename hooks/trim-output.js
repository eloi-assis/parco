#!/usr/bin/env node
// PostToolUse hook for Bash: keeps oversized command output out of the context.
// Deterministic, no network, no model. The full output is always saved to a file
// whose path is printed, so nothing is lost. Bash only: Read/Edit/Write output
// must stay exact, because edits match against it.
//
// Env: PARCO=off or PARCO_TRIM=0 disables; PARCO_TRIM_CHARS sets the threshold.
const fs = require('fs');
const os = require('os');
const path = require('path');

const LIMIT = parseInt(process.env.PARCO_TRIM_CHARS, 10) || 12000;
const HEAD = 30, TAIL = 80, MAX_SALVAGE = 60, CONTEXT = 2;
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const PROBLEM = /error|fail|fatal|panic|exception|traceback|denied|not found|cannot|warn|assert|undefined|✗|✖/i;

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
function elide(text, savedTo) {
  const lines = text.split('\n');
  if (lines.length <= HEAD + TAIL) return null; // few very long lines: leave as is
  const keep = new Set();
  let salvaged = 0;
  for (let i = HEAD; i < lines.length - TAIL && salvaged < MAX_SALVAGE; i++) {
    if (!PROBLEM.test(lines[i])) continue;
    salvaged++;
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
    `[parco: output trimmed from ${lines.length} lines; lines that look like problems were kept. Output as received saved to: ${savedTo} (read it with Grep or a ranged Read if anything seems missing).]`,
  ].join('\n');
}

function trim(text, savedTo) {
  const scrubbed = scrub(text);
  const result = scrubbed.length > LIMIT ? (elide(scrubbed, savedTo) || scrubbed) : scrubbed;
  return result.length < text.length * 0.9 ? { result, lossy: result !== scrubbed } : null;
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
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: { hookEventName: 'PostToolUse', updatedToolOutput: { ...r, stdout: t.result, stderr: '' } },
      }));
    } catch (e) {} // silent: the original output stays
  });
}

if (require.main === module) main();
module.exports = { scrub, elide, trim, LIMIT };
