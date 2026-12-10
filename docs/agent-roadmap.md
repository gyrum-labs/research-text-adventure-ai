<!-- page-version: 1.0.0 status: draft last-reviewed: 2026-12-10 -->

# Agent experiment roadmap

The roadmap tracks ten outcomes for repeatable agent experiments. The offline checks below
verify current behavior and the committed comparison grid. The epic remains open for the
evidence gaps and paid ledger reconciliation.
Operator commands and browser workflows are in the [user guide](userguide.md).
[Roadmap ticket](https://warp.gyrum.ai/items?q=22704).

## Evidence by outcome

| Outcome | Status and evidence |
| --- | --- |
| 1. Browser selection and real-model acceptance | Both baseline worlds completed in Chromium using the scripted policy. The browser acceptance PR reports that the first real-model hotfix attempt failed after four turns and replayed. Its raw transcript is held outside this checkout. [Browser acceptance](https://github.com/gyrum-labs/research-text-adventure-ai/pull/26). |
| 2. Repeatability | The third batch reported 9 of 10 mission solves and 4 of 10 hotfix solves at the recorded versions. The offline batch tests check plan shape, refusal before spend, retained failure and exact replay. The historical plan, ledger and raw transcripts are needed for an independent recount. [Batch findings](batch-findings-third-run.md). |
| 3. Live limits | The browser shows turns, tokens and time remaining along with the stop reason. [Live limits](https://github.com/gyrum-labs/research-text-adventure-ai/pull/36), [current page-game limits](https://github.com/gyrum-labs/research-text-adventure-ai/pull/52). |
| 4. Saved runs and replay | A new Chromium context reopened and replayed both baseline scripted runs with matching chains and zero provider requests. [Run history](https://github.com/gyrum-labs/research-text-adventure-ai/pull/38). |
| 5. Pause and resume | Chromium reopened both baseline worlds with the same paused run on the running server. At turn 2 it recovered the public room, 170 tokens and the original caps. The run waited for an explicit Resume. Both continuations used a local provider test double. [Server tests](../tests/server/pause-resume.test.ts), [watch panel tests](../tests/web/watch-view.test.ts). |
| 6. Context comparison | The historical scorecards report matched arms and expose effects from the old output cap and loop guard. Recounting from raw runs requires the retained operator records. The current-limit rerun remains pending. [Initial comparison](strategy-comparison-2026-11-24.md), [follow-ups](strategy-followups-2026-11-25.md), [rerun ticket](https://warp.gyrum.ai/items?q=24897). |
| 7. Model comparison | Five live models attempted three matched hotfix seeds each at version 1.0.5. One of 15 runs solved. The reported spend was $0.221135, and the plans and transcripts are held in the operator's recovery records. [Model comparison](https://github.com/gyrum-labs/research-text-adventure-ai/pull/41). |
| 8. Harder scenario | The archive exhibit shipped with two success routes, terminal failure and exact replay. Chromium reproduced both successes and the failure in both session modes. [Archive exhibit PR](https://github.com/gyrum-labs/research-text-adventure-ai/pull/58), [offline acceptance](../tests/roadmap/acceptance.test.ts). |
| 9. Cooperating agents | The archive team has a scripted conservator and registrar. A public mount report and accession tag pass between the roles on one shared game. Twelve turns open the exhibit, and a five-turn run stops after both roles act. Both runs replay exactly with zero inference. [Operator command](userguide.md#run-the-archive-team), [offline acceptance](../tests/roadmap/acceptance.test.ts). |
| 10. QuestJS family comparison | The independently owned QuestKit port and differential tests cover the scenario and gold path. The retained final grid contains 20 solves in 150 runs across three models, five conditions and ten seeds. [Merged comparison](https://github.com/gyrum-labs/research-text-adventure-ai/pull/27), [retained grid](../results/exp-08/summary.json). |

The QuestKit write-up identifies differences in available verbs, scope and state handling. Its
authoring sizes reproduce at the original comparison revision. The native `adventure.ts` and
`gold-path.ts` total 569 lines and 18,578 bytes. QuestKit's `world.ts` includes the reference route
and totals 431 lines and 11,323 bytes.
[Original comparison revision](https://github.com/gyrum-labs/research-text-adventure-ai/commit/960767b3b68d6f38ce623ff615de2f1c5d0b910b).
[Experiment 08 write-up](../experiments/exp-08-the-engine-comparison/README.md).

## Paid work

The original roadmap sets a shared $1 ceiling. The third repeatability report records $0.279
in cumulative roadmap spend at that point. The five-model comparison records the owner raising
the ceiling to £15. The later limits ticket uses £15 for its planned 105-run comparison, and the
staff ticket names £15 as the approved project ceiling with $2.93 booked at its snapshot.
[Original roadmap](https://warp.gyrum.ai/items?q=22704), [five-model comparison](https://warp.gyrum.ai/items?q=22984),
[limits ticket](https://warp.gyrum.ai/items?q=23474), [staff ticket](https://warp.gyrum.ai/items?q=23492).

The current-limit rerun needs the operator's raw ledgers to reconcile charges and outstanding
reservations. The historical comparison locates its plans, ledgers and transcripts outside the
repository. Its published scorecards are available in Git. [Historical comparison](strategy-comparison-2026-11-24.md).

At the catalogue rates checked on 9 December 2026, the conservative reservation for the full
context rerun was $1.456 before earlier charges or holds. Before dispatch, record the current
prices, the balance after booked charges and outstanding holds, and the currency conversion basis
for the £15 ceiling. Proceed only when the reservation fits that balance. The matrix remains
unrun. [Published rate catalogue](https://openrouter.ai/api/v1/models).

## Current-limit context comparison protocol

The proposed matrix pairs seeds 1 through 10 across `none`, `full`, `window`, `structured` and
`map`. It uses `mission-impossible` 1.0.4 and `hotfix-2-4-1` 1.0.7, with
`deepseek/deepseek-v4-flash` and `z-ai/glm-5.3-flash` at temperature zero. That gives 200 planned
cells. Fix the execution revision and record the complete manifest before dispatch.

Use 25 turns, 40,000 total tokens and 120 seconds per run. The first request has a 3,000-token
output allowance. A cutoff can trigger up to two retries, with allowances of 6,000 and 12,000
when the remaining run budget permits. A three-turn unchanged streak is recorded and play
continues. [Shipped limits](../SPEC.md#112-the-page-games-limits-stated-once).

Keep the outcome, wall time, charge or outstanding hold, and transcript for every attempted cell.
Report missing outcomes explicitly and count recorded failures as non-solves. Count a reply as
empty when at least one attempt returned a response, all responses contained zero visible text,
and no command resulted.
Use reply records with a provider response as the denominator. Report provider failures, turns,
stop reasons, freeze streaks and cutoff retries for each context. Cite old-limit results only in a
labelled historical section.

Compare contexts on matched seeds within each world and model. Use a two-sided exact McNemar test
for each of ten context pairs, with Holm adjustment at 0.05 within that world and model. Report
paired solve-rate differences and conservative pairwise 95% intervals. Calculate 97.5% exact
binomial intervals for the proportions of seeds solved only by the left or the right context.
Subtract the right interval's upper bound from the left interval's lower bound, and the right
interval's lower bound from the left interval's upper bound. Call a group with missing outcomes
inconclusive. In a complete group, report a distinguishable pair only if its adjusted
value meets the threshold. Report all other complete groups as having no distinguishable difference
in this seed set. [Exact paired test](https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html),
[Holm adjustment](https://search.r-project.org/R/refmans/stats/html/p.adjust.html),
[Exact binomial intervals](https://www.stat.ethz.ch/R-manual/R-devel/library/stats/html/binom.test.html).

An offline recount checked all 200 fixture transcripts against their plans and ledgers. It counted
20 empty replies, 20 provider failures, 20 cutoff reply records and 40 freeze records. These are
fixture counts. The live comparison still depends on the ledger reconciliation above.

## Remaining acceptance

Run `npm run check` for the assembled offline suite. The roadmap tests play both baseline worlds
through the browser client in memory and over HTTP, exercise the archive and its team, and
recount the committed QuestKit grid. The other checks cover the server and browser contracts.

| Check | Offline verification |
| --- | --- |
| Limits and interruption | [Live run tests](../tests/server/live-ai.test.ts), [runner budgets](../tests/runner/budgets.test.ts) and [display tests](../tests/web/limits.test.ts) cover usage, cancellation and stop reasons. |
| Saved runs and continuation | [Saved run tests](../tests/server/saved-runs.test.ts) verify persistence and inference-free replay. [Pause and resume tests](../tests/server/pause-resume.test.ts) verify cumulative caps and memory through the server. |
| Paid-run mechanics | [Batch tests](../tests/runner/batch.test.ts) verify a planned twenty-cell batch, refusal before spend, clipping initial requests and cutoff retries, unsettled reservations and replay. [Matrix tests](../tests/runner/matrix.test.ts) and [reports](../tests/cli/exp-05.test.ts) check comparison and reporting behavior with test doubles. |
| Local preview | `curl http://127.0.0.1:8789/api/health` listed all three adventures and returned the configured limits without inference. |

The epic still needs independently inspectable historical plans and transcripts for the paid
comparisons and a reconciled spend ledger. Verify each paid record against its scenario revision,
limits and authorization. [Roadmap acceptance criteria](https://warp.gyrum.ai/items?q=22704).
