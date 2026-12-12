# Sources

The registry the monthly sentinel works from. One row per project. `pin` is the
commit last reviewed. `copy` says whether that project's licence lets code or
prose be copied into this MIT-licensed repository (with the notice its licence
requires, recorded in NOTICE); `no` means ideas only, in our own words.

Last full review: 2026-12-07.

## Watched: ideas already in parco

| Repository | Licence | copy | pin | Watch these paths | What parco took | Evidence when reviewed |
|---|---|---|---|---|---|---|
| DietrichGebert/ponytail | MIT | yes | ebd8654c2c62 | `skills/ponytail/SKILL.md`, `AGENTS.md`, `benchmarks/results/` | The smallest-complete-change ladder; one small test for risky logic; end with what was skipped | Author's benchmark, 39 tasks x 5 runs on Opus: -53% code, -26% cost; correctness level with no skill |
| JayPokale/Chisle | MIT | yes | 2f927e7bfaf2 | `skills/chisle/SKILL.md`, `hooks/chisle-compress-output.js`, `docs/benchmarks.md`, `CHANGELOG.md` | PostToolUse trimming with an allowlist and the tool's response shape; narrow at the source; no unasked structure | Author's benchmark with raw data and confidence intervals; saves on Sonnet and Opus, not significant on Haiku; one task cost 111% of bare |
| JuliusBrussee/caveman | Apache-2.0 | yes | c1b12c1771c2 | `skills/caveman/SKILL.md`, `docs/HONEST-NUMBERS.md`, `docs/releases/` | The never-cut floor; bounded narration; full prose for warnings and persisted text | Own doc: 3% less output than an "answer concisely" control; output was 0.3% of tokens in one 662-session set |
| drona23/claude-token-efficient | MIT | yes | 0d30a6db75af | `CLAUDE.md`, `profiles/`, `benchmark/SUMMARY.md` | Do not re-read unchanged files; keep the rules small | Own rerun: headline did not reproduce; -1% to -18% output by model |
| zdk/lowfat | Apache-2.0 | yes | 9754d860853f | `README.md`, `crates/lowfat-plugin/embedded/` | Summary-first git commands | One small repo, directional only |
| microsoft/TokenEconomizer | MIT | yes | 7993da53b422 | `README.md`, `PLUGIN.md`, `experiments/` | Repository facts in the audit; same failure twice, change approach | Paper: 18-31% lower cost on 277 SWE-Bench tasks, headless; interactive effect unmeasured |
| alexgreensh/token-optimizer | PolyForm-Noncommercial-1.0.0 | **no** | 21c31fe1535c | `README.md`, `CONTROLLED-A-B-BENCHMARK.md` | The audit checklist items and compaction timing, reworded | One controlled A/B, 20 runs a side: -11% on command-heavy work, -15.7% on a large grep, re-reads inconclusive |
| rtk-ai/rtk | Apache-2.0 CLI, **BUSL-1.1 engine** | **no** | 15bbde24ccd7 | `README.md`, `src/filters/`, `CHANGELOG.md` | Nothing copied; its issue list set our safeguards (never hide failures, keep the original) | Independent benchmark below |
| tahadz2008/rtk-token-benchmark | MIT | yes | a6f65de9f18c | `README.md` | Where filtering pays: JSON, lockfiles, recursive listings, grep. Where it does not: source reads | 277 files, one machine, no task-success measure |
| mksglu/context-mode | **Elastic-2.0** | **no** | e2220d17aadc | `README.md`, `src/core/policy/` | Ranged reads over whole-file reads, as a rule only | Own bench in bytes; no quality measure |
| headroomlabs-ai/headroom | Apache-2.0 | yes | d72e56fbbc58 | `README.md`, `headroom/transforms/read_lifecycle*` | The finding that most Read bytes are stale or superseded | Own traffic data; QA benchmarks, not coding tasks |

## Watched: not adopted, revisit if evidence changes

| Repository | Licence | copy | pin | Why not adopted |
|---|---|---|---|---|
| colbymchenry/codegraph | MIT | yes | 2571b3d11a82 | Needs an index, a daemon and an MCP server; telemetry on by default. Optional separate tool. -44% cost on its own benchmark, quality unmeasured |
| MinishLab/semble | MIT | yes | 22a6c4c6ec1a | Needs an index and a model download. Retrieval-level evidence only |
| thedotmack/claude-mem | Apache-2.0 | yes | b1887292f0eb | Background model calls cost tokens; no end-to-end benchmark; analytics on by default |
| OthmanAdi/planning-with-files | MIT | yes | 130035dd645a | Improves continuity but adds tokens on every tool call |
| DanMcInerney/architect-loop | MIT | yes | 28dca7dca75e | A workflow, not a saving; no measurements. Model tiering is already a rule here |
| ilindaniel/ponytail-lite | MIT | yes | e7b42dc2d384 | A copy of ponytail's rules without evidence of its own |
| ooples/token-optimizer-mcp | MIT | yes | 47fd0b4de6a4 | Hooks, proxy and MCP server for bounded and diff-only reads. Author's paired SWE-bench Verified runs on Sonnet: 0.63x-0.70x cost, 83 vs 84 resolved over nine small runs; its own data say the rules file carried most of the saving. Method only in its PR #559. Parco's read rules already cover it |
| redhat-et/ripwire | Apache-2.0 | yes | 657cf6078b13 | Ranked code map CLI plus a SessionStart text. Author's pilot: 8 SWE-bench Lite tasks x 3 seeds on Sonnet, resolution level, -9% output tokens; session text cut turns, token effect within noise. Needs a native binary |
| ojuschugh1/sqz | Apache-2.0 OR MIT (Elastic-2.0 before 2.0.0) | yes, from 2.0.0 | 68cccfba8d77 | Output compressor with session dedup references. Fixture benchmarks only, fact recall 359/359; task success not measured. 0% on source reads, ls, find. Watch its repeated-output and folding results for the trimmer |
| vincentkoc/tokenjuice | MIT | yes | e07ec80caf62 | Rule-based command output reducer via PreToolUse rewrite. Fixture token counts only, no task or cost measure; one rival's campaign puts it at -13.6% cost |
| jgravelle/jcodemunch-mcp | Dual-Use License 1.3 (non-commercial) | **no** | 42fde1355fc1 | Symbol index MCP server; savings telemetry on by default; its tool answers carry text telling the agent what to say to the user. Lookup-level benchmark (15 lookups); one third-party A/B, 50 runs on Sonnet, one task: -5.7% cost |
| Graphify-Labs/graphify | Apache-2.0 (older parts MIT) | yes | da1245e36793 | Knowledge graph with Read/Grep guard hooks fetched via uvx; semantic pass calls a model. Code benchmark is n=6 questions on Opus, coverage not token saving |
| AxiomCodeAI/axiomcodegraph | **FSL-1.1-Apache-2.0** (source-available) | **no** | 0fa6e1d90392 | Code graph with skill, five MCP tools and hooks; needs a native engine and an index. Benchmarks measure call resolution and Defects4J test selection, not tokens; "up to 50% fewer tool calls" asserted without a published method |
| cytostack/openwolf | **AGPL-3.0** | **no** | 8568f41aa8a9 | Per-project index, memory and hooks (repeat-read warning, Bash output shortening with the original cached). Its own 2.5.3 release notes claim no net token saving and list the paired evaluation as outstanding; an A/B harness exists with no published results |
| INK-Q/agy-fast | MIT | yes | 9c993ae827f0 | Antigravity-only MCP server that batches searches, reads and edits. Author's observational comparison, 14 vs 7 sessions on different days, model unstated: -33.7% turns, -31.5% estimated quota; quality unmeasured. Batching independent calls is already default Claude Code behaviour |

## Watched: external helper models (basis of the parco-helper add-on)

None of these publishes a measured saving of Claude tokens. Watch for one, and
for changes in free-tier terms. Never write a vendor quota into parco.

| Repository | Licence | copy | pin | What it is | Verdict when reviewed |
|---|---|---|---|---|---|
| szeider/consult7 | MIT | yes | 33ebc7b4b853 | One MCP tool: files plus a question to a large-context model, answer written to a file | Best design, and the model for `ask.js`; uses paid models; passes the API key on the command line |
| BeehiveInnovations/pal-mcp-server | Apache-2.0 | yes | 7afc7c1cc96e | MCP server for second opinions; shells out to other agent CLIs | Stale since 2025-12; runs other CLIs with auto-approve; tool definitions cost context |
| jamubc/gemini-mcp-tool | MIT with a non-commercial clause | **no** | 588e73dfff07 | MCP tools over Google's agent CLI | Source of the claim that the free CLI tier ended 2026-06-18 (unverified) |
| rawveg/ollama-mcp | AGPL-3.0 | **no** | c11354c24d68 | 14 MCP tools over local models | Too many tool definitions; plain `ollama run` is enough |
| musistudio/claude-code-router | MIT | yes | 6b6ca0cbc473 | Router that swaps the model behind Claude Code | Replaces Claude; not delegation |
| decolua/9router | MIT | yes | 1f3117cd4102 | Router with account rotation | Routes subscription logins; do not adopt |
| Alishahryar1/free-claude-code | AGPL-3.0 | **no** | 88a00ba0388e | Proxy running Claude Code on other providers | Replaces Claude; savings claims without method |

## Rejected: do not re-propose without new evidence

| Repository | Reason |
|---|---|
| teamchong/pxpipe | Renders context as images; misreads exact data on current Claude models by its own account; rewrites API traffic |
| HKUDS/TokenWise | "Up to 50%" savings with no method, model or task count; one run per agent. Output filtering with recall, as parco's trimmer already does |
| lennney/stop-that-shit | Scope-creep guard, not a measured saving; its own paired Codex runs showed no effect over baseline and its EVIDENCE.md says to claim none. Parco's ladder covers the rule |
| lucasrosati/claude-code-memory-setup | Obsidian memory guide; its own benchmarks README says the 71.5x claim cannot be reproduced, and its one measurement shows `/resume` adding a median ~21.8K tokens |
| chipfighter/context-attachment-manager | Request-rewriting proxy for old images and PDFs, with auto-update; its own evals are cost-neutral or worse (1.3x cost on Haiku, $3.01 vs $3.10 on Sonnet); text-only coding sessions do not benefit |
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
