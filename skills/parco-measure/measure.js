#!/usr/bin/env node
'use strict';
// Totals for whole Claude Code sessions, read from their transcripts, so the same job can be
// compared with a setting off and on. Counts what was billed, never what a tool says it cut.
//   node measure.js [--json] [label=]<transcript.jsonl | session id>...
//   node measure.js --list [project dir]      newest transcripts for a project (default: cwd)
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
// Billing weight of each token class relative to one uncached input token of the same model.
// Only used when the transcript carries no recorded cost. Override with PARCO_WEIGHTS (JSON).
const WEIGHTS = Object.assign({ input: 1, cacheRead: 0.1, cacheWrite5m: 1.25, cacheWrite1h: 2, output: 5 },
  JSON.parse(process.env.PARCO_WEIGHTS || '{}'));

function lines(file) {
  const out = [];
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l) continue;
    try { out.push(JSON.parse(l)); } catch { /* a line still being written */ }
  }
  return out;
}

function resolve(arg) {
  if (fs.existsSync(arg)) return path.resolve(arg);
  if (fs.existsSync(ROOT)) {
    for (const d of fs.readdirSync(ROOT)) {
      const f = path.join(ROOT, d, arg + '.jsonl');
      if (fs.existsSync(f)) return f;
    }
  }
  throw new Error('no transcript found for: ' + arg);
}

function measure(file) {
  const calls = new Map(); // one API request can be written as several lines: keep one per message id
  const m = { file, prompts: 0, toolCalls: 0, toolResultChars: 0, compactions: 0, subagents: 0,
    recordedUSD: null, first: null, last: null };
  const subDir = file.replace(/\.jsonl$/, '') + path.sep + 'subagents';
  const subs = fs.existsSync(subDir) ? fs.readdirSync(subDir).filter(f => f.endsWith('.jsonl')).map(f => path.join(subDir, f)) : [];
  m.subagents = subs.length;
  for (const [f, sub] of [[file, false], ...subs.map(s => [s, true])]) {
    for (const d of lines(f)) {
      const t = d.timestamp && Date.parse(d.timestamp);
      if (t && !sub) { m.first = m.first === null ? t : Math.min(m.first, t); m.last = Math.max(m.last || 0, t); }
      if (d.type === 'cost-state' && typeof d.totalCostUSD === 'number') m.recordedUSD = Math.max(m.recordedUSD || 0, d.totalCostUSD);
      if (d.type === 'system' && /compact/i.test(d.subtype || '')) m.compactions++;
      const msg = d.message;
      if (!msg) continue;
      const content = Array.isArray(msg.content) ? msg.content : [];
      if (d.type === 'assistant') {
        const u = msg.usage || {};
        const cw = u.cache_creation || {};
        const w1h = cw.ephemeral_1h_input_tokens || 0;
        const prev = calls.get(msg.id) || { tools: 0, output: 0 };
        calls.set(msg.id || d.uuid, {
          sub, model: msg.model || '?', input: u.input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0,
          cacheWrite1h: w1h, cacheWrite5m: Math.max(0, (u.cache_creation_input_tokens || 0) - w1h),
          output: Math.max(prev.output, u.output_tokens || 0),
          tools: prev.tools + content.filter(b => b && b.type === 'tool_use').length,
        });
      } else if (d.type === 'user') {
        const results = content.filter(b => b && b.type === 'tool_result');
        for (const r of results) m.toolResultChars += typeof r.content === 'string' ? r.content.length : JSON.stringify(r.content || '').length;
        if (!results.length && !d.isMeta && !sub) m.prompts++;
      }
    }
  }
  const zero = () => ({ requests: 0, input: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, output: 0 });
  m.tokens = zero(); m.byModel = {}; m.subRequests = 0;
  for (const c of calls.values()) {
    const b = m.byModel[c.model] || (m.byModel[c.model] = zero());
    for (const o of [m.tokens, b]) { o.requests++; for (const k of Object.keys(WEIGHTS)) o[k] += c[k]; }
    m.toolCalls += c.tools;
    if (c.sub) m.subRequests++;
  }
  m.requests = m.tokens.requests;
  m.resent = m.tokens.cacheRead + m.tokens.cacheWrite5m + m.tokens.cacheWrite1h + m.tokens.input;
  // Weighted units mix models at their own input price, so they only compare runs on the same models.
  m.units = Math.round(Object.keys(WEIGHTS).reduce((s, k) => s + m.tokens[k] * WEIGHTS[k], 0));
  m.minutes = m.first === null ? 0 : Math.round((m.last - m.first) / 6000) / 10;
  return m;
}

const fmt = n => n === null || n === undefined ? '-' : typeof n === 'number' && !Number.isInteger(n) ? n.toFixed(2) : String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const ROWS = [
  ['requests (trips)', m => m.requests], ['  of which subagent', m => m.subRequests], ['tool calls', m => m.toolCalls],
  ['prompts typed', m => m.prompts], ['compactions', m => m.compactions],
  ['input sent, all trips', m => m.resent], ['  cache read', m => m.tokens.cacheRead],
  ['  cache write', m => m.tokens.cacheWrite5m + m.tokens.cacheWrite1h], ['  uncached', m => m.tokens.input],
  ['output tokens', m => m.tokens.output], ['tool output chars', m => m.toolResultChars],
  ['weighted units', m => m.units], ['recorded cost USD', m => m.recordedUSD], ['wall minutes', m => m.minutes],
];

function table(cols) { // cols: [{name, m}]
  const w = Math.max(...ROWS.map(r => r[0].length));
  const cw = cols.map(c => Math.max(c.name.length, ...ROWS.map(r => fmt(r[1](c.m)).length)) + 2);
  const out = [' '.repeat(w) + cols.map((c, i) => c.name.padStart(cw[i])).join('')];
  for (const [name, get] of ROWS) out.push(name.padEnd(w) + cols.map((c, i) => fmt(get(c.m)).padStart(cw[i])).join(''));
  return out.join('\n');
}

function mean(ms) { // average of several runs under one label, shaped like a measurement
  const avg = f => { const v = ms.map(f); return v.some(x => x === null) ? null : v.reduce((a, b) => a + b, 0) / v.length; };
  const r = x => x === null ? null : Math.round(x * 100) / 100;
  const t = {}; for (const k of ['input', 'cacheRead', 'cacheWrite5m', 'cacheWrite1h', 'output']) t[k] = Math.round(avg(m => m.tokens[k]));
  const o = { tokens: t };
  for (const k of ['requests', 'subRequests', 'toolCalls', 'prompts', 'compactions', 'resent', 'toolResultChars', 'units', 'recordedUSD', 'minutes']) o[k] = r(avg(m => m[k]));
  return o;
}

function compare(groups) { // {label: [measurements]} -> lines with the change from the first label
  const labels = Object.keys(groups);
  const means = labels.map(l => mean(groups[l]));
  const out = [table(labels.map((l, i) => ({ name: `${l} (n=${groups[l].length})`, m: means[i] })))];
  for (let i = 1; i < labels.length; i++) {
    const d = (a, b) => a ? ((b - a) / a * 100).toFixed(1) + '%' : 'n/a';
    const key = means[0].recordedUSD !== null && means[i].recordedUSD !== null ? 'recordedUSD' : 'units';
    out.push(`${labels[i]} vs ${labels[0]}: ${key === 'units' ? 'weighted units' : 'cost'} ${d(means[0][key], means[i][key])}, trips ${d(means[0].requests, means[i].requests)}, minutes ${d(means[0].minutes, means[i].minutes)}`);
  }
  if (labels.some(l => groups[l].length < 2)) out.push('Fewer than two runs per label: one run cannot tell a real change from run-to-run noise.');
  out.push('This table does not know whether the job succeeded. Check each run\'s result before comparing its cost.');
  return out.join('\n');
}

function list(dir) {
  const d = path.join(ROOT, path.resolve(dir).replace(/[^A-Za-z0-9]/g, '-'));
  if (!fs.existsSync(d)) return 'no transcripts for ' + path.resolve(dir);
  return fs.readdirSync(d).filter(f => f.endsWith('.jsonl')).map(f => ({ f: path.join(d, f), t: fs.statSync(path.join(d, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t).slice(0, 10).map(x => new Date(x.t).toISOString().slice(0, 16) + '  ' + x.f).join('\n');
}

function main(argv) {
  const json = argv.includes('--json');
  const args = argv.filter(a => a !== '--json');
  if (args[0] === '--list') return console.log(list(args[1] || process.cwd()));
  if (!args.length) return console.log('usage: measure.js [--json] [label=]<transcript.jsonl | session id>...   |   measure.js --list [dir]');
  const groups = {}; const all = [];
  for (const a of args) {
    const i = a.indexOf('=');
    const label = i > 0 && !fs.existsSync(a) ? a.slice(0, i) : null;
    const m = measure(resolve(label ? a.slice(i + 1) : a));
    all.push({ name: label || path.basename(m.file, '.jsonl').slice(0, 8), m });
    if (label) (groups[label] || (groups[label] = [])).push(m);
  }
  if (json) return console.log(JSON.stringify(all.map(x => Object.assign({ label: x.name }, x.m)), null, 1));
  console.log(Object.keys(groups).length > 1 ? compare(groups) : table(all));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { measure, mean, compare };
