---
name: parco-measure
description: >
  Measure what a whole Claude Code job cost (trips, tokens resent, recorded cost,
  time) from session transcripts, and compare the same job with a setting, plugin,
  hook or rule off and on. Use when the user runs /parco-measure or asks whether a
  token saver, rule, MCP server or parco itself really saves anything.
---

# Parco measure

A saver's own counter says what it cut. The bill is the whole job: roughly the size of the conversation times the number of trips that resend it. Cutting a slice while adding a trip can cost more. So compare whole jobs, never a tool's score.

## Protocol
1. Pick one real job with a result that can be checked (tests pass, the bug is gone). Write the prompt down and note the starting commit.
2. For each arm (for example `off` and `on`), at least twice: reset the code to the starting commit, start a fresh session with the same model and effort, paste the same prompt, let it finish, check the result, then leave the session. Do not `/clear` in the middle of a run. To turn parco off for an arm, start Claude Code with `PARCO=off`, and take the parco block out of the project's `CLAUDE.md` or `AGENTS.md` if it has one (`node install.js <project dir> --remove` from the parco folder); for the output trimmer alone, `PARCO_TRIM=0`.
3. Find the transcripts: `node "${CLAUDE_SKILL_DIR}/measure.js" --list <project dir>`.
4. Compare: `node "${CLAUDE_SKILL_DIR}/measure.js" off=<run> off=<run> on=<run> on=<run>` (a transcript path or a session id).

## Reading the table
- **requests (trips)**: API round trips, subagents included. More trips with the saver on is the usual way a saver loses.
- **input sent, all trips**: every token sent across all trips, mostly cache reads. This is the pile.
- **recorded cost USD**: what Claude Code itself recorded for the session, subagents included. Use it when present. **weighted units** is the fallback (token classes at their billing weight) and only compares runs that used the same models.
- **wall minutes** includes time waiting for the person.

## Reporting
State the job, model, effort, runs per arm, each run's result (worked or not) and the change in cost, trips and time. A run that failed is reported, never averaged in silently. With fewer than two runs per arm, or a difference smaller than the spread between runs of the same arm, say the test does not show a difference. Never report tokens a tool claims to have cut.
