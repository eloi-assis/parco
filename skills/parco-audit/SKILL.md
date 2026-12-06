---
name: parco-audit
description: >
  Audit this machine's and this project's Claude Code setup for fixed token
  overhead (what every request pays before any work starts) and rank the fixes.
  Use when the user runs /parco-audit or asks why sessions are expensive, what is
  eating context, or how to cut token cost of their setup.
---

# Parco audit

Measure, rank, propose. Change nothing until the user picks what to apply.

## Measure
Estimate tokens as characters / 4 and say that it is an estimate.

1. Always-loaded instructions: `CLAUDE.md` at user, project and parent levels, files they import, `AGENTS.md`, memory files. Report size of each. Flag: over 200 lines, the same rule in two files, workflows that only matter for one kind of task.
2. Skills and commands: count and total size of their descriptions (the body loads only on use). Flag unused ones. A folder such as `_archived/` inside `skills/` still loads.
3. MCP servers and tools: list the configured servers and whether tool search (deferred tools) is on. Flag servers that are broken, duplicated or not used in this project.
4. Hooks that inject text on every prompt or every tool call: list them with the size they add per turn.
5. Plugins: list those enabled; flag overlap (two plugins that inject similar rules).
6. Ignore rules: is there a deny rule for bulk paths the agent never needs (`node_modules`, `dist`, build output, `*.log`, lockfiles)? Do not propose denying paths the agent does need: each blocked attempt costs tokens.
7. Repository facts: does the project record its build, test and lint commands and known environment quirks, so no session has to rediscover them?
8. Model defaults: main model, subagent model, reasoning effort. Flag a top-tier model used for mechanical subagent work.
9. If session transcripts are readable, sample the last few: share of tokens in tool output, files read more than once, commands whose output was over 10 KB, number of compactions.

## Report
One table, largest saving first: item, where it is, estimated tokens per request or per session, proposed fix, and what could break. Then one line with the fix to apply first.

## Rules for fixes
- Move, do not delete: a workflow leaves `CLAUDE.md` for a skill or a referenced file.
- Change tool lists, MCP servers and always-loaded files between sessions, not during one: it rewrites the cached prefix and re-bills the whole context.
- Removing a rule needs evidence that the model already behaves that way without it.
