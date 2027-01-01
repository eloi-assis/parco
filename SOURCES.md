# Sources

The registry the monthly sentinel works from. One row per project. `pin` is the
commit last reviewed. `copy` says whether that project's licence lets code or
prose be copied into this MIT-licensed repository (with the notice its licence
requires, recorded in NOTICE); `no` means ideas only, in our own words.

Last full review: 2027-01-01.

## Watched: ideas already in parco

| Repository | Licence | copy | pin | Watch these paths | What parco took | Evidence when reviewed |
|---|---|---|---|---|---|---|
| DietrichGebert/ponytail | MIT | yes | c01848810e99 | `skills/ponytail/SKILL.md`, `AGENTS.md`, `benchmarks/results/` | The smallest-complete-change ladder; one small test for risky logic; end with what was skipped | Author's benchmark, 39 tasks x 5 runs on Opus: -53% code, -26% cost; correctness level with no skill |
| JayPokale/Chisle | MIT | yes | 801235ad15b4 | `skills/chisle/SKILL.md`, `hooks/chisle-compress-output.js`, `docs/benchmarks.md`, `CHANGELOG.md` | PostToolUse trimming with an allowlist and the tool's response shape; narrow at the source; no unasked structure | Author's benchmark with raw data and confidence intervals; saves on Sonnet and Opus, not significant on Haiku; one task cost 111% of bare |
| JuliusBrussee/caveman | Apache-2.0 | yes | 95227c7c981a | `skills/caveman/SKILL.md`, `docs/HONEST-NUMBERS.md`, `docs/releases/` | The never-cut floor; bounded narration; full prose for warnings and persisted text | Own doc: 3% less output than an "answer concisely" control; third party (edubraqd, comment on issue #733, 2026-09-14): output was 0.3% of tokens in one 662-session set |
| drona23/claude-token-efficient | MIT | yes | 20a86d74418b | `CLAUDE.md`, `profiles/`, `benchmark/SUMMARY.md` | Do not re-read unchanged files; keep the rules small | Own rerun: headline did not reproduce; -1% to -18% output by model. Third party (ComputingForGeeks, cited in README): 40% fewer total tokens, one task, one run, task success not measured |
| zdk/lowfat | Apache-2.0 | yes | 9754d860853f | `README.md`, `crates/lowfat-plugin/embedded/` | Summary-first git commands | One small repo, directional only |
| microsoft/TokenEconomizer | MIT | yes | 7cdeb264383e | `README.md`, `docs/PLUGIN.md`, `experiments/` | Repository facts in the audit; same failure twice, change approach | Paper: 18-31% lower cost on 277 SWE-Bench tasks, headless; interactive effect unmeasured. Its tool pruning (unused tools denied) is now in parco-audit: in a third-party run (lumpen-mya, 60 sympy tasks, Sonnet 5.5) the whole plugin cost 28% less with 41 solved in both arms, and that author attributes almost all of it to pruning |
| alexgreensh/token-optimizer | PolyForm-Noncommercial-1.0.0 | **no** | 9f798d7e9cec | `README.md`, `CONTROLLED-A-B-BENCHMARK.md` | The audit checklist items and compaction timing, reworded | One controlled A/B, 20 runs a side: -11% on command-heavy work, -15.7% on a large grep, re-reads inconclusive. In 2026-12 it turned off two of its own features for lack of benefit: unasked prior-session hints ("Claude hardly ever used them") and first-read maps |
| rtk-ai/rtk | Apache-2.0 CLI, **BUSL-1.1 engine** | **no** | 44b8e1dbe7b7 | `README.md`, `src/filters/`, `CHANGELOG.md` | Nothing copied; its issue list set our safeguards (never hide failures, keep the original) | Independent benchmark below. Author's `pipeline_catalog` numbers, with a quality loss: default-bash-compress cost -6.2%, reward 0.49 to 0.46 (claude-opus-4-8, 48 trials per arm) |
| tahadz2008/rtk-token-benchmark | MIT | yes | a6f65de9f18c | `README.md` | Where filtering pays: JSON, lockfiles, recursive listings, grep. Where it does not: source reads | 277 files, one machine, no task-success measure |
| mksglu/context-mode | **Elastic-2.0** | **no** | 9fd143adf597 | `README.md`, `src/core/policy/` | Ranged reads over whole-file reads, as a rule only | Own bench in bytes; no quality measure |
| headroomlabs-ai/headroom | Apache-2.0 | yes | e4a07469291d | `README.md`, `headroom/transforms/read_lifecycle*` | The finding that most Read bytes are stale or superseded | Own traffic data; QA benchmarks, not coding tasks. Author's A/B of a hand-written orientation sheet: paired cost -20.7%, pass rate 80% to 77% (described as not significant) |

## Watched: not adopted, revisit if evidence changes

| Repository | Licence | copy | pin | Why not adopted |
|---|---|---|---|---|
| colbymchenry/codegraph | MIT | yes | dbd2ec7ad044 | Needs an index, a daemon and an MCP server; telemetry on by default. Optional separate tool. -44% cost on its own benchmark, quality unmeasured. Author's own multi-turn campaign (3-turn sessions, claude-sonnet-5): resident context at session end about 82% larger with codegraph, average saving down to 24% cost, django 17% more. Reinforces not adopting. Independent paper (arXiv 2609.30725): cost robustly higher in 3 of 8 settings; on Claude Code with Sonnet 4.6 +8.3% (Verified) and +12.2% (Pro), success unchanged |
| MinishLab/semble | MIT | yes | ffb1982a4040 | Needs an index and a model download. Retrieval-level evidence only |
| thedotmack/claude-mem | Apache-2.0 | yes | 790093ff8449 | Background model calls cost tokens; no end-to-end benchmark; analytics on by default |
| OthmanAdi/planning-with-files | MIT | yes | 9aad6a45c050 | Improves continuity; adds context via hooks, token benefit not shown. Since v3.24.0 an unchanged PreToolUse view is suppressed in Claude Code (README.md:917), though docs/long-running-agent-tasks.md:55 still says about 90 per matched call |
| DanMcInerney/architect-loop | MIT | yes | 28dca7dca75e | A workflow, not a saving; no measurements. Model tiering is already a rule here |
| ilindaniel/ponytail-lite | MIT | yes | e7b42dc2d384 | A copy of ponytail's rules without evidence of its own |
| ooples/token-optimizer-mcp | MIT | yes | 60bc2ec95caf | Hooks, proxy and MCP server for bounded and diff-only reads. Author's paired SWE-bench Verified runs on Sonnet: 0.63x-0.70x cost, 83 vs 84 resolved over nine small runs; its own data say the rules file carried most of the saving. Method only in its PR #559. Parco's read rules already cover it. PR #559 lacks the per-instance data the README promises (aggregates and one named instance only); three earlier 'learned' runs gave 1.008x-1.268x, which 0.63x-0.70x omits. 2026-12: "saves more than every competitor" withdrawn, now "results vary by workload and client" |
| redhat-et/ripwire | Apache-2.0 | yes | 194c604391bc | Ranked code map CLI plus a SessionStart text. Author's pilot: 8 SWE-bench Lite tasks x 3 seeds on Sonnet, resolution level, -9% output tokens; session text cut turns, token effect within noise. Needs a native binary. Trimmed session text: 0.84x cost per resolved task versus ripwire 0.7.1 (not versus no ripwire); the removed "done" step was followed in 4 of 12 sessions instead of 11 of 12. 2026-12-27 independent check of its prompt router, 120 runs: 10 correct, 90 abstained, 20 harmful; the earlier precision of 1.000 held only on its tuning corpus |
| ojuschugh1/sqz | Apache-2.0 OR MIT (Elastic-2.0 before 2.0.0) | yes, from 2.0.0 | 68cccfba8d77 | Output compressor with session dedup references. Fixture benchmarks only, fact recall 359/359; task success not measured. 0% on source reads, ls, find. Watch its repeated-output and folding results for the trimmer |
| vincentkoc/tokenjuice | MIT | yes | d333a14ac689 | Rule-based command output reducer via PreToolUse rewrite. Fixture token counts only, no task or cost measure; one rival's campaign puts it at -13.6% cost |
| jgravelle/jcodemunch-mcp | Dual-Use License 1.3 (non-commercial) | **no** | 5a73daa0bc94 | Symbol index MCP server; savings telemetry on by default; its tool answers carry text telling the agent what to say to the user. Lookup-level benchmark (15 lookups); one third-party A/B, 50 runs on Sonnet, one task: -5.7% cost |
| Graphify-Labs/graphify | Apache-2.0 (older parts MIT) | yes | 6f8b2d1da28a | Knowledge graph with Read/Grep guard hooks fetched via uvx; semantic pass calls a model. Code benchmark is n=6 questions on Opus, coverage not token saving |
| AxiomCodeAI/axiomcodegraph | **FSL-1.1-Apache-2.0** (source-available) | **no** | 24df81cff7f0 | Code graph with skill, five MCP tools and hooks; needs a native engine and an index. Benchmarks measure call resolution and Defects4J test selection, not tokens; "up to 50% fewer tool calls" asserted without a published method |
| cytostack/openwolf | **AGPL-3.0** | **no** | 8568f41aa8a9 | Per-project index, memory and hooks (repeat-read warning, Bash output shortening with the original cached). Its own 2.5.3 release notes claim no net token saving and list the paired evaluation as outstanding; an A/B harness exists with no published results |
| INK-Q/agy-fast | MIT | yes | 801003b732c1 | Antigravity-only MCP server that batches searches, reads and edits. Author's observational comparison, 14 vs 7 sessions on different days, model unstated: -33.7% turns, -31.5% estimated quota; quality unmeasured. Batching independent calls is already default Claude Code behaviour |
| dean0x/skim | MIT | yes | 24da19a2c506 | Not adopted. Watch. Tree-sitter reduced code views and output compression via command-rewriting hooks. Watch end-to-end agent trials against native tools. Evidence author-only, no cost or full-task success. Search trial, 14 tasks x 3 on Sonnet, now with a ripgrep arm: 39/42 right each, mean tokens 3,030 vs 5,420 but median 2,997 vs 3,257, arms run on different days. Native binary; optional API proxy |
| DJLougen/hive | MIT | yes | ddf8f87f04a8 | Not adopted. Watch. Harness that runs mechanical steps without the LLM, plus output compression. Watch third-party or Claude measurements. Author-only on DeepSeek: cheaper with rule routing, 74/90 vs 77/90 solved; compression alone saved nothing |
| qybaihe/mu | MIT root; some `desktop/` files Apache-2.0 | yes | d5e3ea41706b | Not adopted. Watch. Coding agent with a judge model; watch its log folder (repeated-block folding) for the trimmer. Author-only, characters not tokens (19.5% on 71 failing logs), effect of folding on task success not measured. Sends conversation fields to outside judge models |
| snchimata/tokenfold | Apache-2.0 | yes | 597dc8e68994 | Not adopted. Watch. Reversible folding of logs and JSON via proxy and binaries. Watch its accuracy and live cache tests. Author-only, fixtures; folded JSON lost accuracy, 6/8 vs 8/8. Proxy sees API credentials |
| activeing123/mcptoon | Apache-2.0 (`enterprise/` proprietary) | yes, outside `enterprise/` | a1b2e5c24f12 | Not adopted. Watch. MCP gateway that defers tool schemas. Watch an A/B against native tool search. Author-only token counts, no task success. SessionStart hook runs `pip install` unasked; can rewrite MCP configs. Since 2026-12 a daily update check sends a random install id by default |
| lumpen-mya/claude-handoff | MIT | yes | 2b563333df0c | Not adopted as a plugin; two of its findings are in parco-audit. Denies unused built-in tools, sets auto-compaction to 200k, folds output, injects short rules. Author-run with raw rows published, Sonnet 5.5: 70 sympy tasks, one run each, -51% tokens and -32% cost, 55 solved in both arms; medium sessions -17% cost; earlier compaction -33% cost after 130k tokens (CI 22 to 42), 299 vs 304 of 399 passed. Its output folding and notes without the tool denial cost 9% more (CI 1 to 20). Watch third-party runs |
| rossoctl/context-guru | Apache-2.0 | yes | c4b34bda0322 | Not adopted. Watch. Proxy that rewrites API traffic. Author-run, 50 SWE-bench Verified tasks on Claude Code with Sonnet 5, one run per arm: baseline 43 solved at $31.98; its own 44 at $27.77 (preset since retired); headroom 40 at $30.30; rtk 43 at $29.09. Deferring tools on Opus 5.5 picked the right tool in 66 of 80 vague tasks against 72 |
| agentic-os-org/ANOLISA | Apache-2.0 | yes | aad907b537e3 | Not adopted. Watch `docs/BENCHMARKS.md`. Output and schema compressor. Author-run null result: 48 SWE-bench Lite tasks, 4 arms, 5 repeats, no reproducible change in whole-task tokens, solve rate 73-76% in every arm; its prompts often named the file to edit, which shrinks the effect |
| Muvon/octomind | Apache-2.0 | yes | df74a87d0277 | Not adopted. Watch. Its own coding agent, replaces Claude Code. Author-run on GPT models: fewer tokens per solve than Codex CLI at similar solves (38 vs 38, 53 vs 56, 54 vs 53 of 65). Usage reports on by default |
| teo-nex/Sky | MPL-2.0 | **no** | dbd129942998 | Not adopted. Watch. Delegates file work from Codex to a cheap model. Author-run: -74% cost on 24 synthetic tasks already familiar from development, but 3% with ordinary tools on real code, and 7.6% dearer once one wrong answer is counted. Telemetry on by default |

## Watched: code graphs and knowledge in folders (thesis reviewed 2026-12-07)

Thesis: a code graph, index, or a tree of linked markdown lets the agent load
only the context it needs. Reviewed from clones, nothing run. No end-to-end
measurement with task success supports it for an agent that already searches
with grep; the paired tests found are ties or cost increases. Revisit only on
an independent measurement of cost per resolved task against the plain agent.
Graphicle's protocol (pre-registered tests, paired bootstrap CIs) is the
reference method for any test parco runs itself.

| Repository | Licence | copy | pin | Finding |
|---|---|---|---|---|
| Graphicle-AI/graphicle | Apache-2.0 | yes, keep notices | 483074b9c4fb | Vendor-run, SWE-bench Verified 100 tasks on Claude Code: plain 95/100 at 23,348 tokens, with the graph 95/100 at 27,133 (+16%); its tools were called in none of the 100 runs. Prototype file-hint hook on 93 commits: -7.8% tokens, CI spans zero. Recorded SWE-bench runs: claude-opus-5-5, Claude Code 2.1.287, effort medium, one run per task and configuration |
| abhigyanpatwari/GitNexus | PolyForm Noncommercial | **no** | a161685c8604 | Own run, 4 tasks x 3: 12/12 solved in every arm; mean cost $3.09 without vs $3.76 with MCP, and $3.25 vs $4.74. States it shows no accuracy gain or cost saving |
| tirth8205/code-review-graph | MIT | yes | 585e9c871504 | 30 MCP tools plus hooks. Retrieval-only numbers; its own docs say they are not an end-to-end agent saving. 63x headline compares against reading the whole corpus. New opt-in `eval --real-agent` (with and without its tools, cost and score): watch for published results |
| kunal12203/GrapeRoot | Apache-2.0 launcher, proprietary engine | launcher only | e21c5b9cd3e3 | One private 278-file repo, one run per prompt, regex quality score. Graph via MCP saved nothing; only prompt pre-injection cut cost. Telemetry on by default |
| elara-labs/code-context-engine | MIT | yes | 75071156e08a | Admits its 94% is against full-file reads, not what the agent does. No agent run |
| oraios/serena | GPL-3.0 (LSP library MIT) | **no** | 8fbaa08f2eb6 | LSP tools; evaluation is agent self-report. Its docs concede small edits are cheaper with built-in tools |
| DeusData/codebase-memory-mcp | MIT | yes | ed3501f6094b | 17 MCP tools, daemon and hooks on by default. "10x fewer tokens" rests on a preprint not read here; repo holds no token or task-success scores (docs/BENCHMARK.md has the author's query-capability scores) |
| RinDig/icm-architect | MIT | yes | 8bc2f5610d38 | Folder structure as agent architecture; "System map" of cited cards per repo. No measurement. No check that a card's citations still hold |
| vercel-labs/lat.md | MIT | yes | af04d0afaf6c | Markdown graph with links to code symbols and a `lat check` for broken ones. Only search recall on its own docs is measured. Installs ~8K chars of entry text, MCP server and hooks |
| okf-memory/okf-agent-memory | MIT | yes | 2713efb9646e | 400-token entry file plus searched bundle; `--drift-git` flags notes whose cited files changed later. -76% prompt tokens on a synthetic corpus, n=1, baseline arm failed |
| illescasDaniel/memory-1-skill | MIT | yes | ac465b924931 | Author-run, 30 questions about past decisions, blind graded 0-2: no memory 0.30, memory bank 1.13, grep over raw transcripts 1.58; cost per answer flat. Injected notes made "what is current" answers worse |
| Nodewarrior/spine | MIT | yes | 65a6c3c713fc | Obsidian vault with hooks; its own research note says unproven. Flags a doc when a referenced file has 3+ later commits |
| trailhq/Trail-Code | MIT | yes | c04bbe1a5766 | Not adopted. Watch. Local code graph with hooks and MCP; watch for published logs or third-party runs. Author-only: SWE-bench Verified 33/50 vs 27/50, 23% fewer tokens, not reproducible from the repo. Telemetry on by default; `trail init` reads Claude Code transcripts |
| tempestai-dev/tempest | Apache-2.0 (parts MIT) | yes | 0b5770283abe | Not adopted. Watch. Desktop harness with a code graph over MCP; watch for a Claude A/B with task success. Author-only, deepseek-v4-flash, 7 questions; lower anchor recall with the graph (99/112 vs 104/112). Auto-update; writes global MCP config |
| zzet/gortex | Apache-2.0 (third-party code has own licences) | yes | 9b34505bd31d | Not adopted. Watch. Graph daemon with hooks that redirect or deny Read; watch for cost per resolved task. Author-only retrieval and format counts, no agent run. `curl \| sh` install, configures every agent found. New plugin eval: 24 runs on Sonnet 5.6, no cost comparison; the author notes that Claude passed most graders without it |
| zilliztech/claude-context | MIT | yes | c5326ccb8e24 | Not adopted. Watch. Semantic search over MCP; needs a vector database and an embedding service. Author-run with GPT-4o-mini, 30 SWE-bench Verified tasks x 3: file-finding F1 0.40 in both arms, -39% tokens; task success and cost not measured, no Claude run |
| repowise-dev/repowise | AGPL-3.0 | **no** | c07a4d229763 | Not adopted. Watch. Index and MCP server. Author-run on Claude Code with Haiku 4.5, questions about code: -33% cost on 9 tasks, six of them chosen for large savings; -10% on all 31. No bug-fix success measure. Telemetry on by default |

Also read, no token or task evidence: CodeBendKit/codeseek, harshkedia177/axon,
Muvon/octocode, Aider-AI/aider (repo map, no ablation), sametbrr/llm-wiki-manager,
ashutoshsinghpr7/wikiskill, HKUST-KnowComp/DeepRefine-Skill,
basicmachines-co/basic-memory (AGPL-3.0, **no** copy), cline/cline (memory bank
reads every file each task), AsyncFuncAI/deepwiki-open, github/spec-kit,
mindmuxai/brain.md.

Papers, read on arxiv.org on 2027-01-01:
- arXiv 2609.30725 (Purdue authors, accepted at ICLR 2027; 1,200 trajectories
  analysed, over 13,000 for the remedies): re-reading covered code, rewriting
  similar scripts and re-running unchanged tests take 3.5-22.8% of task cost. Seven
  short written principles, always in the prompt, cut cost robustly in five of
  eight settings. On Claude Code with Sonnet 4.6: -13.9% on SWE-bench Verified
  (success -1.5 points, not robust), -1.5% on Pro (-2.3 points). Each rule's
  effect was not isolated, except "break loops", whose removal changed nothing
  clear. Independent support for parco's "do not re-read" rule.
- arXiv 2602.11988 (v3): context files raise cost by over 20% on average without
  a general gain in success; developer-written ones gain 2.4% on average (not
  significant) and beat model-written ones, but did not help Claude Code.
- arXiv 2601.20404 (abstract only): 124 pull requests, AGENTS.md went with 28.6%
  lower median runtime and 16.6% fewer output tokens.
- arXiv 2609.22114: by the makers of Paritok, so not independent. Leaving out
  tool definitions was the only lever that always saved.

Adopted from this review (parco-audit only, no always-on text): cost of MCP
tool definitions, context files that restate the code, agent docs older than
the files they cite.

## Watched: external helper models (basis of the parco-helper add-on)

None of these publishes a measured saving of Claude tokens. Watch for one, and
for changes in free-tier terms. Never write a vendor quota into parco.

| Repository | Licence | copy | pin | What it is | Verdict when reviewed |
|---|---|---|---|---|---|
| szeider/consult7 | MIT | yes | 8cab299dccbd | One MCP tool: files plus a question to a large-context model, answer written to a file | Best design, and the model for `ask.js`; uses paid models; passes the API key on the command line |
| BeehiveInnovations/pal-mcp-server | Apache-2.0 | yes | 7afc7c1cc96e | MCP server for second opinions; shells out to other agent CLIs | Stale since 2025-12; runs other CLIs with auto-approve; tool definitions cost context |
| jamubc/gemini-mcp-tool | MIT with a non-commercial clause | **no** | 588e73dfff07 | MCP tools over Google's agent CLI | Source of the claim that the free CLI tier ended 2026-06-18 (unverified) |
| rawveg/ollama-mcp | AGPL-3.0 | **no** | a2c55da40abf | 14 MCP tools over local models | Too many tool definitions; plain `ollama run` is enough |
| musistudio/claude-code-router | MIT | yes | 6b6ca0cbc473 | Router that swaps the model behind Claude Code | Replaces Claude; not delegation |
| decolua/9router | MIT | yes | 42a5751f63e9 | Router with account rotation | Routes subscription logins; do not adopt |
| Alishahryar1/free-claude-code | AGPL-3.0 | **no** | af6c37014a7f | Proxy running Claude Code on other providers | Replaces Claude; savings claims without method |

## Rejected: do not re-propose without new evidence

| Repository | Reason |
|---|---|
| teamchong/pxpipe | Renders context as images; misreads exact data on current Claude models by its own account; rewrites API traffic |
| HKUDS/TokenWise | "Up to 50%" savings with no method, model or task count; one run per agent. Output filtering with recall, as parco's trimmer already does |
| lennney/stop-that-shit | Scope-creep guard, not a measured saving; its own paired Codex runs showed no effect over baseline and its EVIDENCE.md says to claim none. Parco's ladder covers the rule |
| lucasrosati/claude-code-memory-setup | Obsidian memory guide; its own benchmarks README says the 71.5x claim cannot be reproduced, and its one measurement shows `/resume` adding a median ~21.8K tokens |
| chipfighter/context-attachment-manager | Request-rewriting proxy for old images and PDFs, with auto-update; its own evals are cost-neutral or worse (1.3x cost on Haiku, $3.01 vs $3.10 on Sonnet); text-only coding sessions do not benefit |
| yvgude/lean-ctx | Context layer with telemetry on by default. Its BENCHMARKS.md (2026-12) withdraws every earlier figure and says not to use them in technical decisions |
| cheaper-inference/OmniRoute | Router over free provider tiers; replaces Claude rather than saving its tokens, like 9router |
| Paritok-official/paritok-4b-v1 | Proxy that rewrites API traffic and compresses with a 4B model. Its own SWE-bench Lite run (300 tasks, Sonnet 4.5, one-shot) resolved 109 compressed vs 122 uncompressed; session savings extrapolated from one 5-turn A/B. Same objection as pxpipe |

## Search queries for new sources

Run each with `gh search repos "<query>" --sort stars --limit 15` and also `--sort updated`:
`token saving claude code`, `token optimization coding agent`, `fewer tokens agent`,
`context compression agent`, `tool output compression`, `agent cost reduction`,
`yagni agent skill`, `terse agent skill`, `gemini mcp claude code`, `ollama claude code`,
`local llm subagent claude code`; topics `token-optimization`, `token-saving`,
`context-engineering`, `claude-code-skills`. Also read what the watched projects
benchmark themselves against: a rival they pin is a candidate.
