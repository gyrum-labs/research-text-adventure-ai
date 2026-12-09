/*
 * The agent CLI: run a policy against the adventure, headless.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Adventure } from '../kernel/types.js';
import { ArchiveTeam } from '../agents/archive-team.js';
import { ScriptedPolicy } from '../agents/scripted.js';
import { RandomPolicy } from '../agents/random.js';
import type { AgentPolicy } from '../agents/policy.js';
import { DEFAULT_MAX_TURNS, run } from '../runner/run.js';
import { PAGE_GAME_LIMITS } from '../runner/limits.js';
import { renderObservation } from '../kernel/render.js';
import { Transcript } from '../runner/transcript.js';
import { goldPathFor } from '../adventures/index.js';

/** The offline policies available through the agent command. */
export type PolicyName = 'scripted' | 'random' | 'cooperative';

export interface AgentOptions {
  adventure: Adventure;
  policy: PolicyName;
  seed?: number;
  maxTurns?: number;
  transcriptPath?: string;
  quiet?: boolean;
}

/** Run the selected policy and write its transcript and summary. */
export async function runAgent(options: AgentOptions): Promise<void> {
  const seed = options.seed ?? 1;
  const team = options.policy === 'cooperative';
  const maxTurns = options.maxTurns ?? (team ? PAGE_GAME_LIMITS.maxTurns : DEFAULT_MAX_TURNS);
  if (team && options.adventure.id !== 'archive-exhibit') {
    throw new Error('The cooperative policy requires --scenario archive-exhibit.');
  }
  if (team && (!Number.isInteger(maxTurns) || maxTurns < 1 || maxTurns > PAGE_GAME_LIMITS.maxTurns)) {
    throw new Error(`The cooperative turn budget must be an integer from 1 to ${PAGE_GAME_LIMITS.maxTurns}.`);
  }

  const transcriptPath =
    options.transcriptPath ?? `runs/${options.policy}-${seed}/${options.adventure.id}.jsonl`;
  mkdirSync('runs', { recursive: true });

  const transcript = new Transcript(transcriptPath, {
    type: 'header',
    runId: `${options.policy}-${seed}`,
    adventure: options.adventure.id,
    adventureVersion: options.adventure.version,
    adventureHash: 'sha256:unversioned',
    policy: options.policy,
    provider: null,
    model: null,
    seed,
    maxTurns,
    startedAt: new Date().toISOString(),
    engineVersion: '0.1.0',
  });

  let policy: AgentPolicy;
  if (team) {
    policy = new ArchiveTeam((handoff) => {
      transcript.write({ type: 'handoff', ...handoff });
      if (!options.quiet) {
        console.log(`handoff ${handoff.from} -> ${handoff.to}: mount checked, ${handoff.accessionTag} held.`);
      }
    });
  } else {
    policy = options.policy === 'scripted'
      ? new ScriptedPolicy(goldPathFor(options.adventure.id))
      : new RandomPolicy(options.adventure, seed);
  }

  // The room is shown when it changes, so a headless run reads like a
  // transcript of somebody playing rather than a list of outcomes.
  let lastRoom: string | undefined;
  const result = await run({
    adventure: options.adventure,
    policy,
    maxTurns,
    budgets: team ? PAGE_GAME_LIMITS : undefined,
    transcript,
    onCommand: ({ raw }) => {
      if (policy.actor !== undefined && !options.quiet) console.log(`${policy.actor}> ${raw}`);
    },
    onObservation: (observation) => {
      if (options.quiet) return;
      if (observation.room.id === lastRoom) return;
      lastRoom = observation.room.id;
      console.log('');
      // The outcome was already printed by onMessage, so the room view does
      // not repeat it.
      console.log(renderObservation({ ...observation, messages: [] }));
    },
    onMessage: (message) => {
      if (!options.quiet && message.length > 0) console.log(message);
    },
  });

  transcript.close();

  if (!options.quiet) {
    console.log('');
    console.log(`outcome: ${result.outcome}`);
    console.log(`turns:   ${result.turns}${team ? ` / ${maxTurns}` : ''}`);
    console.log(`hash:    ${result.hash}`);
  }
  console.log(`transcript: ${transcriptPath}`);
  writeFileSync(
    `${transcriptPath}.summary.json`,
    `${JSON.stringify(
      {
        outcome: result.outcome,
        reason: result.reason,
        turns: result.turns,
        parseErrors: result.parseErrors,
        invalidActions: result.invalidActions,
        hash: result.hash,
      },
      null,
      2,
    )}\n`,
  );
}
