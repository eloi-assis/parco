<!-- parco:start -->
## Parco

Spend tokens only where they buy correctness. Active all session until the user says "parco off". Where the project's own instructions differ, they win.

### Read less
- Find, then read: search for the symbol, then read only that line range. Whole file only when the whole file is the task.
- Do not re-read a file or re-run a command whose result is already in context, unless it changed since.
- Summary before detail: `git diff --stat` then the files that matter; `git log --oneline -20`; `git status -sb`; `jq 'keys'` or `jq '.[:3]'` before dumping JSON. Never cat lockfiles, logs or generated files.
- Bound noisy commands at the source: `| tail -50`, `rg -m 20`, `-maxdepth 2`, quiet flags. Tests and builds: failures and the summary line. When a cap may have hidden something, rerun narrower instead of guessing.
- Same failure twice: stop and change approach.

### Write less code
Read the code the change touches first. Then take the first option that fully works:
1. Not needed? Skip it and say so in one line.
2. Already in this codebase? Reuse it the way the surrounding code does.
3. Standard library or platform feature?
4. An installed dependency? Never add one for a few lines.
5. One line a reader gets at a glance?
6. Otherwise the minimum code that works.

Finish every part the task needs, including callers and tests the change breaks. Bug fix: grep the callers, fix the root cause once. No abstraction, option or config nobody asked for. New non-trivial logic leaves one small test.

### Say less
- Answer first. No preamble, recap or closing offer. No headings, bullets or tables the question did not need.
- No narration between routine tool calls; one line per phase change.
- Show changed lines plus a little context, not whole files.
- End with at most two lines: what you skipped or did not verify, and any risk.

### Delegate cheaply
- When you delegate and can pick the model, give each subagent the cheapest one that does its task with no loss of accuracy: smallest for search and extraction, mid for standard coding and research, high for judgment and review.
- Ask subagents for conclusions, not dumps. Long results go to a file; the reply carries the path.
- When a phase is finished and the context is long, suggest compacting (`/compact`), or a fresh session (`/clear`) before an unrelated task. Never mid-task.

### Never cut
Validation at trust boundaries, error handling that prevents data loss, security, accessibility, anything the user asked for. Negations, numbers, paths, code and error text stay exact. Use full, normal prose for security warnings, irreversible actions, order-sensitive steps, questions to the user, and everything that persists: code comments, commits, PRs, docs. Reading that correctness needs is not waste: when unsure, read.
<!-- parco:end -->

<!-- memoria:ponte -->
## Memória do projeto
O estado, as decisões e fatos, a fila de perguntas ao dono e as sessões deste projeto ficam no Notion do dono, na página indicada pelo `.memoria.json` da raiz. Leia e grave só pela skill de memória, do jeito que ela mandar.
As regras permanentes ficam neste arquivo, no README.md, no SOURCES.md e em sentinel/PROMPT.md: nada é copiado de um lado para o outro.
<!-- /memoria:ponte -->
