<!-- page-version: 1.0.0 status: draft last-reviewed: 2026-12-09 -->

# Agent experiment roadmap

The roadmap tracks ten outcomes for repeatable agent experiments. It remains open while
spend reconciliation and the assembled acceptance check are outstanding.
Operator commands and browser workflows are in the [user guide](userguide.md).
[Roadmap ticket](https://warp.gyrum.ai/items?q=22704).

## Evidence by outcome

| Outcome | Status and evidence |
| --- | --- |
| 1. Browser selection and real-model acceptance | The browser offers the mission and the hotfix world. The retained first hotfix attempt failed after four turns, and its transcript replayed. [Browser acceptance](https://github.com/gyrum-labs/research-text-adventure-ai/pull/26). |
| 2. Repeatability | The third batch retained ten runs per world. The mission solved 9 of 10 and the hotfix solved 4 of 10 at the recorded versions. [Batch findings](batch-findings-third-run.md). |
| 3. Live limits | The browser shows turns, tokens and time remaining along with the stop reason. [Live limits](https://github.com/gyrum-labs/research-text-adventure-ai/pull/36), [current page-game limits](https://github.com/gyrum-labs/research-text-adventure-ai/pull/52). |
| 4. Saved runs and replay | Saved runs can be reopened and replayed without inference. [Run history](https://github.com/gyrum-labs/research-text-adventure-ai/pull/38). |
| 5. Pause and resume | An explicit resume carries forward the game, public context and accumulated usage. [Pause and resume](https://github.com/gyrum-labs/research-text-adventure-ai/pull/47). |
| 6. Context comparison | Historical matched arms and their outcomes are available. Later diagnostics exposed effects from the old output cap and loop guard. The current-limit rerun remains pending. [Initial comparison](strategy-comparison-2026-11-24.md), [follow-ups](strategy-followups-2026-11-25.md), [rerun ticket](https://warp.gyrum.ai/items?q=24897). |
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

Warp#22704 sets a shared $1 ceiling for its paid acceptance and research. The third repeatability
report recorded $0.279 in cumulative roadmap spend at that point. Other recorded comparisons also
cite a project ceiling of £15. The operator's records are required to reconcile actual charges and
outstanding reservations against the roadmap allowance.

For the current-limit context rerun, ten seeds over both worlds and five contexts yields 100 runs
per model. At the catalogue rates checked on 9 December 2026, the conservative reservation for the
historical DeepSeek Flash and GLM Flash pair is $1.456, before earlier charges or holds. The matrix
remains unrun. [Published rate catalogue](https://openrouter.ai/api/v1/models).

## Remaining acceptance

Close the roadmap after the offline acceptance covers the ten outcomes and the paid ledger
reconciles. Verify that each reported experiment matches its recorded
world version and limits. See the [roadmap acceptance criteria](https://warp.gyrum.ai/items?q=22704).
