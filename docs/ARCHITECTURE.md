<!-- page-version: 1.0.0 status: draft last-reviewed: 2026-11-08 -->

# Architecture and Decision Record

Companion to `SPEC.md`. `SPEC.md` says **what** to build; this document says **why it is shaped
this way**, and records the decisions taken so far as ADRs. Per `SPEC.md` §19, any decision that
changes the research design is recorded here.

---

## 1. The one-paragraph version

A **pure, deterministic state kernel** reduces an adventure and a command into a new state plus a
stream of events. Adventures are **data**. The agent never sees the adventure's authoring
information. It sees an **observation** built by a single function. A **runner** drives an
**agent policy** against the kernel under budgets and guards, recording a **transcript** whose
**hash chain** makes the run replayable. Three interfaces. Human CLI, browser client, agent
runner. Are thin shells over exactly that.

---

## 2. Layer map

```
┌───────────────────────────────────────────────────────────────────────────┐
│  EDGES                                                                   │
│                                                                          │
│   ┌────────────┐        ┌────────────┐        ┌────────────────────┐    │
│   │ Human CLI  │        │ Web client │        │ Agent CLI / sweep  │    │
│   │  (play)    │        │  (browser) │        │  (headless)        │    │
│   └─────┬──────┘        └─────┬──────┘        └─────────┬──────────┘    │
│         │  Session port         │  Session port           │             │
│         └───────────┬───────────┴───────────┬────────────┘             │
│                     ▼                       ▼                          │
│              ┌──────────────────────────────────────────┐                │
│              │  Session: InMemory │ File │ Http         │                │
│              └────────────────────┬─────────────────────┘                │
└───────────────────────────────────┼──────────────────────────────────────┘
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│  KERNEL  — pure. No I/O. No clock. No unseeded randomness.                 │
│                                                                          │
│   Adventure (data) ──► reduce(state, command) ──► { state, events }        │
│        │                      ▲                                           │
│        │                      │                                           │
│        │              ┌───────┴────────┐                                  │
│        │              │ CommandParser  │   ┌──────────────────────────┐  │
│        │              └────────────────┘   │ observation.ts           │  │
│        │                                   │ THE ONLY state→agent     │  │
│        │                                   │ boundary                 │  │
│        ▼                                   └──────────────────────────┘  │
│   goals.ts · hints.ts · render.ts · hash.ts                              │
└───────────────────────────────────┬──────────────────────────────────────┘
                                    ▼  Observation
┌───────────────────────────────────────────────────────────────────────────┐
│  AGENTS                                                                  │
│   AgentPolicy (Strategy) ── ScriptedPolicy │ RandomPolicy │ LlmPolicy   │
│                                    │                                     │
│                              LlmProvider (port)                         │
│                          Anthropic │ OpenAI │ Ollama │ Mock              │
└───────────────────────────────────┬──────────────────────────────────────┘
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│  RUNNER                                                                  │
│   budgets · loop detection · transcript (JSONL) · hash chain             │
│   metrics · failure classifier (F1–F9) · experiment sweep                │
└───────────────────────────────────────────────────────────────────────────┘
```

**Dependency rule (enforced by test + lint):** arrows point inward only. `kernel` imports nothing
from `agents`, `runner`, `cli`, `server` or `web`. `adventures` imports only kernel *types*.

---

## 3. Why the seams are where they are

### 3.1 The kernel/state seam is the experiment

The kernel is where determinism lives, and determinism is what makes a result checkable. If the
kernel could read the clock or the filesystem, every transcript would need a caveat. So the kernel
is a pure function of `(adventure, state, command)`, and the hash chain is a function of the state
alone.

### 3.2 The observation seam is the perception control

One function, `src/kernel/observation.ts`, converts state into the agent's view. Two consequences
follow, and both are tested rather than asserted:

- An adventure author **cannot** leak the gold path by accident, because the observation builder
  never receives the gold path, the hint table, or the action predicates.
- The human view and the agent view can differ. The human sees prose; the agent may see JSON, or
  JSON plus the list of legal actions. Same state, different surface.

This is the TextWorld *information mask* principle, reimplemented (`docs/RESEARCH-CONTEXT.md` §4.3,
D3).

### 3.3 The policy seam is what makes the comparison fair

`AgentPolicy` is a single interface. The runner cannot tell a scripted policy from a random one
from an LLM. Therefore a result about "condition C" is a statement about the *condition*, not about
the harness. The human CLI, the scripted gold path and the random baseline all go through the
identical loop.

### 3.4 The session seam defers the deployment decision

The kernel is pure, so it runs identically in Room and in a browser. `Session` is the swappable
part: `InMemory` (default, zero infrastructure), `File` (persistence), `Http` (server-held state
for the live agent demo and for future multi-agent work). See `SPEC.md` §14 for the full
pros/cons analysis.

---

## 4. Decision records

Format: context → decision → consequences. Status is `Accepted` for all entries unless noted.

### ADR-001: Build a custom kernel

**Context.** Adventure engines exist and are good (QuestJS, ink, TextWorld. See
`docs/RESEARCH-CONTEXT.md` §2). Adopting one would fix the observation surface, the determinism
guarantees and the vocabulary to whatever that engine chose. The research question is precisely
about what an agent can perceive and do.

**Decision.** Build a small pure kernel in the game's own vocabulary: *rooms, objects, doors,
flags, actions, goals, turns*.

**Consequences.** We own determinism and the perception surface. We pay for ~15 mechanics of
implementation, bounded by a 6-predicate / 8-effect DSL. The organisation-simulation goal
(`SPEC.md` §18) becomes *another adventure* rather than a new engine. QuestJS and ink remain
available as Phase 8 comparisons.

### ADR-002: The kernel speaks an adventure vocabulary *(superseded by ADR-016)*

**Status:** Superseded on 7 November 2026 by **ADR-016**, at the project owner's direction.
The reasoning below is retained because it explains what changed and why.

**Context.** A kernel that knows about rooms and keys cannot be pointed at a different domain
without modification, which was thought to forfeit the "reusable for organisation simulation" goal.

**Decision (as originally taken).** The kernel knows only generic terms. `Node`, `Entity`,
`Connection`, `WorldState`. And adventure semantics are expressed as neutral data.

**Consequences (as originally foreseen).** The vocabulary is less self-documenting for a reader
expecting an adventure game. ADR-016 reverses this trade-off deliberately.

### ADR-003: The observation is built by exactly one function

**Context.** TALES' qualitative analysis attributes a large share of agent failure to grounded
reasoning, acting on objects seen but not present in the current location, and to inductive
failures where an environment's uninformative feedback ("nothing happened") prevents learning.

**Decision.** `src/kernel/observation.ts` is the only path from state to agent view. It receives the
state plus *public* adventure fields only.

**Consequences.** "No privileged information" becomes a testable property (`tests/leakage.test.ts`)
rather than an intention. The cost is that adventure authors cannot hand-tune the agent's view per
action; they must express visibility as state.

### ADR-004: Error messages must be informative and recoverable

**Context.** ALFWorld answers every failure, including a parse failure, with "nothing happened".
Agents cannot infer why they failed, so they repeat the same failing action.

**Decision.** Every failure message states what was attempted, what was wrong, and what is
possible. The contract is specified in `SPEC.md` §8.2 and is a fixture-asserted property.

**Consequences.** Slightly more implementation work in the kernel. In exchange, `recoveryRate`
(`SPEC.md` §12.2) is a meaningful metric rather than a measure of environmental opacity.

### ADR-005: The parser never repairs the agent's intent

**Context.** It is tempting for the parser to resolve "the keycard" to "keycard" or to guess a
near-miss verb. Doing so would silently convert the agent's errors into successes.

**Decision.** Alias resolution is allowed only via the adventure's **declared** alias table. Nothing
else is repaired, and a failed parse returns an error the agent can act on.

**Consequences.** `invalidActionRate` and `hallucinationRate` measure the agent, not the parser.
The agent is given a chance to recover, which the transcript records.

### ADR-006: `THINK:` / `COMMAND:` envelope, one command per turn

**Context.** ReAct interleaves reasoning and action; ReflAct-style work shows the reasoning step
matters in ALFWorld, ScienceWorld and Jericho.

**Decision.** The LLM emits an optional `THINK:` line and exactly one `COMMAND:` line. The
extraction chain is deterministic and its route is recorded as a metric. The `thinking` flag is a
recorded experimental variable.

**Consequences.** Transcripts stay machine-readable. The THINK line is advisory. The kernel never
parses it. So a model that ignores the format still costs only one extraction failure.

### ADR-007: Context strategy is a first-class experimental variable

**Context.** Reflexion bounds its episodic memory to the last three reflections specifically to
avoid prompt-window overflow. TALES attributes degradation with game length to "relevant
information getting lost in the ever increasing context". BenchTrace reports agents forgetting
early lessons as noise accumulates. The user's own org-simulation intent raises the same question:
*give the agent the whole conversation, or a summary of where it is?*

**Decision.** Four strategies. `none`, `full`, `window` (N=5), `structured` (a derived known-facts
block). `structured` is the recommended default.

**Consequences.** The experiment can answer H5 rather than assume it. The `structured` block must be
derived only from the agent's own observation history, which is tested.

### ADR-008: Masked legal actions are a condition, not the default

**Context.** Jericho's template-based action space (select template, fill blanks) was the practical
route to non-trivial IF scores. A masked action list is the LLM analogue.

**Decision.** Free-form commands are the primary condition; a masked condition (the observation
carries `legalActions`) is one arm of the matrix.

**Consequences.** H2 is answerable. Masking also risks teaching the agent the answer if implemented
carelessly. The masked list must contain only *legal* commands, never *useful* ones.

### ADR-009: Goals are graded functionally, not by path

**Context.** WebArena grades tasks by checking the **end state** of the application, not the action
sequence. Path-based grading would punish valid alternative routes and inflate the gold-path
constraint.

**Decision.** `GoalSpec` with `achievedWhen` predicates. A run succeeds when every goal's
predicates hold, regardless of the route taken.

**Consequences.** Multiple successful routes are possible and are measurable via `wasteRatio`. The
BFS oracle still computes the shortest path for the efficiency denominator.

### ADR-010: Engine determinism is guaranteed; model determinism is not, and is never claimed

**Context.** LLM sampling is non-deterministic unless a provider supports a fixed seed. TALES
handles this with 5 repeats per game and multiple seeds.

**Decision.** Guarantee the *engine* is exactly reproducible (hash chain + replay). Record the
model id, prompt hash, seed, date and git commit in every transcript header. Never state that an
agent run can be reproduced exactly.

**Consequences.** "Reproducible" in this repo means: the environment is exactly reproducible, and
the agent's trajectory is fully recorded and replayable against the recorded hash chain.

### ADR-011: Client/server is a swappable session, not an architectural commitment

**Context.** The brief raised the choice between an all-in-memory browser client and a
server-held state. The two have genuinely different costs.

**Decision.** Kernel pure + `Session` interface with `InMemory`, `File` and `Http` implementations.
The browser client defaults to `InMemory` (zero infrastructure, GitHub Pages deployable). The agent
runner always uses `InMemory` in-process. `Http` mode exists for the live agent demo and future
multi-agent work.

**Consequences.** The infrastructure decision is deferred rather than forced, and the choice is a
configuration flag rather than a rewrite. The live-demo capability requires running the server.
documented as optional.

### ADR-012: Plain `fetch` for provider adapters; no vendor SDKs

**Context.** Vendor SDKs churn, pull large dependency trees, and obscure exactly what was sent to
the provider. Which matters for a research artefact.

**Decision.** A `LlmProvider` interface implemented with `fetch` for Anthropic, OpenAI-compatible
and Ollama, plus a `Mock`. Runtime dependencies are limited to `zod` and `commander`.

**Consequences.** We own request formatting and error handling, including transient-error
classification, which the runner's budgets depend on. Provider-specific features are only available
if we implement them.

### ADR-013: The failure taxonomy is operational, and a first-class deliverable

**Context.** TALES classifies failures cognitively (spatial / deductive / inductive / grounded),
which requires reading reasoning traces. BenchTrace finds that *diagnosis* is the primary
bottleneck. Models are poor at identifying what went wrong.

**Decision.** Classify failures **operationally** from the transcript alone (F1–F9,
`SPEC.md` §12.3): parsing, hallucination, planning, ordering/precondition, exploration failure,
lethal trap, budget exhaustion, provider error, abstention. Exactly one code per failed run.

**Consequences.** Classification is deterministic and testable without a model in the loop. We lose
the cognitive depth of TALES' taxonomy; the two should be reported side by side in `RESULTS.md`,
using the THINK traces for the cognitive view and the transcript for the operational one.

### ADR-014: Report every model we run, including weak ones

**Context.** TALES includes only models reaching ≥90% on its synthetic screening task. That is
reasonable for a leaderboard and wrong for us: the failures of weak models are the data.

**Decision.** Report every model, every condition, every seed. No screening.

**Consequences.** More runs and a wider, more informative failure distribution. Larger cost.
mitigated by the `mock` provider for development and by per-run budgets.

### ADR-015: Our numbers are not comparable to TALES' and we say so

**Context.** TALES gives the agent almost no domain information; we give a mission brief and a
command grammar. The metrics also differ (normalised score vs binary goal completion).

**Decision.** `RESULTS.md` must not place our success rates on the TALES axis. We cite TALES
qualitatively. For the failure-mode vocabulary, the environment-attribute table, and the
observation that human-written games are where agents collapse.

**Consequences.** We lose the convenience of a direct comparison. We gain a defensible result.
This is recorded as threat V7 in `SPEC.md` §17.

---

### ADR-016: The kernel speaks the adventure's own vocabulary *(supersedes ADR-002)*

**Status:** Accepted, 7 November 2026, at the project owner's direction.

**Context.** ADR-002 kept the kernel in a neutral vocabulary (`node`, `entity`, `connection`,
`world`) so it could be "pointed at other worlds" without modification. In practice this made the
code and the specification harder to read, and it did not make the organisation simulation any
easier to write. The mapping had to be written either way. The owner's stated long-term aim is
that an organisation *is* an adventure game: state held centrally, each agent given its current
situation and a command vocabulary. Under that aim, the adventure vocabulary is not a
simplification to be engineered around. It is the model.

**Decision.** The kernel speaks the game's own language: `Room`, `GameObject`, `Door`,
`GameState`, `Adventure`, and verbs named as actions. The neutral vocabulary is removed. An
organisation simulation is written as **another adventure**. Teams as rooms, tickets as objects,
handoffs as doors. And the question "does the metaphor hold?" becomes the Phase 7 research
question rather than an engineering problem.

**Consequences.**
- The code reads like what it is. A reader can follow `SPEC.md` §6 without a translation table.
- The kernel is no longer reusable for a non-adventure domain without an adapter. That cost is
  accepted and made explicit: `SPEC.md` §18 now documents the mapping and the seam rather than
  claiming the kernel is domain-neutral.
- The predicate/effect DSL is unchanged in shape; only the names change (`in_room`,
  `object_in_room`, `carrying`, `set_object_flag`, …). No new machinery.
- `docs/ADVENTURES.md` replaces `docs/SCENARIOS.md`.
- This supersedes ADR-002, which is retained for the record.

---

### ADR-017: Anything carried can be read, and a refusal is never untrue

**Status:** Accepted, 25 November 2026, at the project owner's direction.

**Context.** Every read rule accepted only objects in the room, so nothing in the pocket could be
read. And the parser answered any command that named a carried object with "You can't see anything
called ... here", which is false. In a matrix of 833 probes across both shipped worlds, all 198
refusals of that shape were said about something the agent was holding. Recorded runs show agents
believing the refusal and repeating the command until the run ended. Nine of ten runs of one model
on the hotfix world stalled on its incident ticket.

**Decision.** Three things. The rulebook gains `arg_within_reach`, the bound object is in the room
or carried, and every read rule uses it: what you hold, you can read. The parser tells the truth
when a command does not take what the player is carrying. It names the object as carried and says
the command works only on the room. And the interface is tested as a whole: a walk of every world,
every step of its solution, everything in view or in the pocket, and every listed command fails on
any refusal that claims a thing within reach cannot be seen. A change to the interface is compared
against the recorded matrix, which is how a change shows that nothing else moved.

**Consequences.** The hotfix world is 1.0.6. Its incident ticket is readable, and says what an
incident record says and nothing about which move to make. Results recorded before are never
pooled with results recorded after. Other commands still take only what is in the room; only their
refusals changed. The rulebook has eleven predicates.

### ADR-018: The page game's limits give room to think, and a streak ends nothing

**Status:** Accepted, 25 November 2026, at the project owner's direction (warp#23474).

**Context.** The page game is the measuring instrument. Its limits were 20 turns,
30,000 tokens, 300 output tokens per request and 120 seconds, and a guard ended a
run on its third turn in an unchanged state. The records of 25 November showed
three of them spending a run's budget before the model could use it. A cap of 300
output tokens pays for a model's hidden reasoning before it pays for any reply:
one model lost 43 per cent of its turns to replies that arrived with nothing in
them, and with the cap alone raised it solved 10 of 10 where it had solved 1 of
10. The guard counted a look as an unchanged turn and gave an agent two quiet
turns after every move. It ended 9 of 10 of another model's runs, in one case one
turn after the world had said "It wants the incident ticket." And of 21 runs that
used all 20 turns, 19 had one of two objectives done and 19 were still changing
the world in their last three turns.

**Decision.** The limits are stated once, in `src/runner/limits.ts`, and the batch
and the live page take them from there: 25 turns, 40,000 tokens a run, 3,000
output tokens a request, 120 seconds. A reply the provider cut off is asked for
again in the same turn with the room doubled, at most twice, and every attempt is
written to the transcript with how it ended and how many tokens were reasoning.
The guard no longer ends a run. It counts the longest streak of turns that left
the world as they found it, and the streaks that reached three, and the run's
final metrics carry both. The batch's report gives the solve rate, then the solved
runs by fewest turns, then every unsolved run with why it ended.

**Consequences.** A model that reasons before it answers can answer. A model that
looks before it acts is no longer ended for looking. Every page-game number
recorded before this date belongs to the old limits, is never pooled with a number
recorded after, and every document that cites one says so. The kernel's
`loop_detected` outcome stays in its type because recorded runs carry it, and the
runner no longer produces it. The sandbox sets no output cap and had no guard.
Its shift length follows separately. The words each model service uses for the
end of a reply are a seam with something outside the project: they are written
down once (`SPEC.md` 10.2), with a test for every word named there.

### ADR-019: A world's number moves when its rules move

**Status:** Accepted, 8 December 2026 (warp#23476).

**Context.** PR #51 (warp#23465) widened the read rules of both shipped worlds: a carried thing became
readable. The hotfix world moved 1.0.5 → 1.0.6. Mission-impossible changed the same way and stayed at
1.0.3, so two materially different worlds share one number and are told apart only by source revision.
A recording before the change (1.0.3 at `1480db6`) solved 0 of 10 with either context; one after it
(1.0.3 at `7dea3fc`) solved 10 of 10 with the notepad and 3 of 10 with the structured context. A
version is what every plan and transcript header carries, so this is the label results are pooled by.

**Decision.** Mission-impossible is 1.0.4. No room, object, rule or text changes: the version is the
only difference from the baseline. A world's number moves whenever its behaviour changes, and the
entry that records the move names the cause. The version history is the `version` field in the
adventure data, the ADR series here, and the recorded results that cite each revision: there is no
separate changelog, and the numbers in old recordings are never rewritten.

**Consequences.** The 1.0.3 recordings stay 1.0.3 and remain distinguishable by revision until a 1.0.4
recording exists. `tests/kernel/interface-honesty.test.ts` holds each changed world's current number
apart from the number in the recorded interface baseline. A result recorded before a world changes is
never pooled with one recorded after.

### ADR-020: The gate says what its reader takes

**Status:** Accepted, 8 December 2026 (warp#23491), at the project owner's direction of 25 November 2026.

**Context.** The hotfix world's release gate is unlocked by the incident ticket, but examining the gate
said only "A barrier to the east with a reader beside it." Staff and recorded runs spent one to three
moves guessing with the approval code or the deploy credential before an attempted passage named the
ticket anyway, and nine of ten notepad runs on 1.0.6 ended at the gate.

**Decision.** The gate's examination text gains one sentence: "The reader takes the incident ticket."
The lock, the refusals, the success text, the runbook and the ticket are unchanged. Per ADR-019 the
world's number moves 1.0.6 → 1.0.7, and the recorded interface picture is brought to agree for this
sentence only: `tests/kernel/interface-honesty.test.ts` counts exactly the steps where the gate is in
view and expects the new sentence appended there and nowhere else.

**Consequences.** Records made on 1.0.6 and earlier keep naming those versions and are never pooled
with records made on 1.0.7. Fresh experiment records after this merge name 1.0.7.

### ADR-021: A second way to play: the staff door

**Status:** Accepted, 8 December 2026 (warp#23492).

**Context.** The page game is the measuring instrument: one browser, one player, limits that changed on
25 November precisely so its numbers stay comparable. The owner wanted a second instrument — independent
staff playing shifts from folders of their own, with notes carried between shifts — without disturbing
the first. A prototype played live before the ticket was filed proved the shape (one model solved its
first shift in 19 of 20 moves; a handbook carrying staff's own suggestions lifted solves from 1 in 10
to 7 in 10), but its code never reached this repository.

**Decision.** Staff mode is a door on the existing session server, not a new engine. The server holds
the true state behind `POST /api/staff` plus one command route; the staff command sends exactly one
move per call over a raw fetch and carries no adventure data. What returns is the public observation
and the remaining moves — no snapshot, reset, demo or page session exists for a staff id, and a
path-like command is refused before it spends a move. Shifts allow 20 moves (`STAFF_MAX_MOVES` in
`src/runner/limits.ts`), every sent command counting, enforced server-side. The office is drawn into
the staff folder as read-only files after every move; the notebook is the member's own file, handed
between shifts untouched, blank only under an explicit control. The server records every command
beside what it produced; a recorded shift replays in `staff.ts` and must land exactly. The exit
interview is asked once, with no tools, under four fixed headings, recorded once and refused a
second time. The page game, its limits and the kernel are untouched. The written design is
`docs/staff-mode.md`.

**Consequences.** Live model rosters remain a separate, ledgered decision: this mode ships verified
with scripted staff and pays for no inference. The record endpoint is operator-facing (the staff
command never surfaces it), which keeps the staff member's one door intact. If the prototype branch
ever surfaces, its handbook wording — the part that moved solves — should be reconciled against
`HANDBOOK_TEXT` in `src/cli/staff.ts` rather than adopted blind.

## 5. Open decisions for the implementing agent

Per `SPEC.md` §19, these have documented defaults. An implementer who changes one must record an
ADR here.

| # | Decision | Default | Needs an ADR if changed? |
|---|---|---|---|
| 1 | Whether goals are disclosed to the agent | Yes. Objectives disclosed, method withheld | Yes (changes the perception model) |
| 2 | Hint budget for LLM agents | 3 per run, identical across conditions | No, unless hints become privileged |
| 3 | Free-text vs masked actions | Free-text primary; masked is one arm | Yes (changes the matrix) |
| 4 | `THINK:` enabled by default | On | No. Recorded as a variable |
| 5 | Temperature | 0.7 for the seeded matrix; 0 as a supplementary arm | No. Recorded as a variable |
| 6 | Whether the turn budget is disclosed | Yes | Yes (changes the task) |
| 7 | Which providers and models | ≥1 Anthropic, ≥1 OpenAI-compatible, Ollama optional | No |
| 8 | Whether `results/` is committed | Yes. `summary.json`, `summary.md`, `failures.md`; raw runs git-ignored | No |

---

## 6. Diagrams

The layer map is in §2. Two further views are worth keeping in mind:

**The turn loop** (`SPEC.md` §11.1):

```
observe → decide → reduce → record → check goal → (repeat | finish)
   ▲                    │
   └──── observation ◄──┘
```

**The evaluation flow**:

```
adventure ──► runner ──► transcript (JSONL) ──► replay ──► hash chain check
                             │
                             ├──► metrics.json ──► sweep ──► summary.md
                             └──► classifier ──► F1..F9 histogram ──► failures.md
```

---

## 7. Change log for this document

| Date | Change |
|---|---|
| 7 Nov 2026 | Created. ADR-001 … ADR-015 record the decisions taken during specification. |
| 7 Nov 2026 | ADR-016 added: the kernel adopts the adventure vocabulary, superseding ADR-002. |
| 8 Dec 2026 | ADR-019 added: mission-impossible moves to 1.0.4, because PR #51 changed its rules and left its number alone (warp#23476). |
| 8 Dec 2026 | ADR-020 added: the hotfix world's gate examination names the incident ticket; the world moves to 1.0.7 (warp#23491). |
| 8 Dec 2026 | ADR-021 added: staff mode ships as a door on the session server — one move per call, office as files, notebook handoff, recorded and replayable shifts, one exit interview (warp#23492). |
