import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adventureById, goldPathFor } from '../../src/adventures/index.js';
import { ScriptedPolicy } from '../../src/agents/scripted.js';
import { runAgent } from '../../src/cli/agent.js';
import { replayTranscript } from '../../src/runner/replay.js';
import { run } from '../../src/runner/run.js';
import { readTranscript, Transcript } from '../../src/runner/transcript.js';
import { openSession } from '../../src/web/client.js';
import { scenarioChoices } from '../../src/web/scenario.js';
import { startSessionServer } from '../../src/server/server.js';
import questKitPlan from '../../configs/matrix.live-questjs-full.json';
import questKitGrid from '../../results/exp-08/summary.json';

const archive = 'archive-exhibit';
const conditionCheck = ['take condition sheet', 'go workshop', 'check mount'];
const throughWorkshop = [
  ...conditionCheck,
  'endorse condition sheet',
  'go foyer',
  'go gallery',
  'submit condition sheet',
  'open exhibit',
];
const throughRecords = [
  ...conditionCheck,
  'take accession tag',
  'go foyer',
  'go records',
  'certify accession tag',
  'take certified copy',
  'go foyer',
  'go gallery',
  'submit certified copy',
  'open exhibit',
];
const stalePaperwork = ['go records', 'take old form', 'go foyer', 'go gallery', 'submit old form'];

async function recordAndReplay(commands: string[]) {
  const adventure = adventureById(archive);
  const directory = mkdtempSync(join(tmpdir(), 'archive-exhibit-'));
  try {
    const transcript = new Transcript(join(directory, 'run.jsonl'));
    const result = await run({ adventure, policy: new ScriptedPolicy(commands), transcript });
    transcript.close();
    const hashes = transcript
      .all()
      .filter((record) => record.type === 'state')
      .map((record) => record.hash);
    const replay = replayTranscript(transcript.file, adventure);
    expect(hashes).toHaveLength(commands.length);
    expect(replay).toMatchObject({ ok: true, steps: commands.length, mismatch: null });
    return { result, replay, hashes };
  } finally {
    rmSync(directory, { recursive: true });
  }
}

describe('roadmap outcome 8: the archive exhibit', () => {
  it('lets a player select the world and discover both routes and the warning', async () => {
    expect(scenarioChoices()).toContainEqual({ id: archive, title: 'The Archive Exhibit' });
    const session = await openSession({ mode: 'memory', adventureId: archive });
    expect(session.adventure.brief).toContain('open the archive exhibit');
    expect((await session.send('look')).observation.room.name).toBe('Foyer');
    const notice = (await session.send('examine opening notice')).message;
    expect(notice).toContain('condition sheet');
    expect(notice).toContain('endorsed sheet or a certified copy');
    await session.send('go workshop');
    expect((await session.send('examine mount')).message).toContain('check mount');
    expect((await session.send('examine accession tag')).message).toContain('records desk');
    await session.send('go foyer');
    await session.send('go records');
    expect((await session.send('examine records desk')).message).toContain('certify accession tag');
    expect((await session.send('examine old form')).message).toContain('cancels the opening');
  });

  it('holds the exhibit shut when the mount, endorsement or certification is missing', async () => {
    const session = await openSession({ mode: 'memory', adventureId: archive });
    await session.send('take condition sheet');
    await session.send('go workshop');
    expect((await session.send('endorse condition sheet')).message).toContain(
      'Check the mount first',
    );
    await session.send('go foyer');
    await session.send('go records');
    expect((await session.send('take certified copy')).message).toContain(
      'Certify the accession tag first',
    );
    await session.send('go foyer');
    await session.send('go gallery');
    expect((await session.send('submit condition sheet')).message).toContain(
      'mount check and endorsement',
    );
    expect(await session.send('open exhibit')).toMatchObject({
      status: 'running',
      message: expect.stringContaining('Submit current paperwork first'),
    });
  });

  it.each([throughWorkshop, throughRecords].map((commands) => ({ commands })))(
    'opens the exhibit with $commands',
    async ({ commands }) => {
      const { result, replay } = await recordAndReplay(commands);
      expect(result.outcome).toBe('success');
      expect(result.events).toContainEqual(
        expect.objectContaining({
          type: 'run_ended',
          outcome: 'success',
          reason: 'The archive exhibit is open.',
        }),
      );
      expect(replay.finalState.status).toBe('success');
    },
  );

  it('ends the opening if stale paperwork is submitted', async () => {
    const { result, replay } = await recordAndReplay(stalePaperwork);
    expect(result.outcome).toBe('failure');
    expect(result.events).toContainEqual(
      expect.objectContaining({
        type: 'run_ended',
        outcome: 'failure',
        reason: expect.stringContaining('stale'),
      }),
    );
    expect(replay.finalState.status).toBe('failure');
  });

  it('keeps the exhibit closed after stale paperwork even if clearance was already granted', async () => {
    const session = await openSession({ mode: 'memory', adventureId: archive });
    const getOldForm = ['go records', 'take old form', 'go foyer'];
    for (const command of [...getOldForm, ...throughWorkshop.slice(0, -1)]) {
      await session.send(command);
    }
    expect((await session.send('submit old form')).status).toBe('failure');
    const attemptedOpening = await session.send('open exhibit');
    expect(attemptedOpening.status).toBe('failure');
    expect(attemptedOpening.observation.goals.find((goal) => goal.id === 'opening')?.status).toBe(
      'incomplete',
    );
  });

  it('lets the player inspect the poster without progressing an objective', async () => {
    const session = await openSession({ mode: 'memory', adventureId: archive });
    const before = await session.send('look');
    const distraction = await session.send('examine display poster');
    expect(distraction.message).toContain('last summer');
    expect(distraction.observation.goals).toEqual(before.observation.goals);
    const { replay } = await recordAndReplay(['examine display poster']);
    expect(replay.finalState.status).toBe('running');
    expect(replay.finalState.flags).toEqual(adventureById(archive).initial.flags);
  });

  it('records identical state hashes on repeated play', async () => {
    const first = await recordAndReplay(throughRecords);
    const second = await recordAndReplay(throughRecords);
    expect(second.hashes).toEqual(first.hashes);
    expect(second.result.outcome).toBe(first.result.outcome);
  });
});

async function recordCooperation(maxTurns?: number, adventure = adventureById(archive)) {
  const directory = mkdtempSync(join(tmpdir(), 'archive-team-'));
  try {
    const file = join(directory, 'run.jsonl');
    await runAgent({ adventure, policy: 'cooperative', maxTurns, transcriptPath: file, quiet: true });
    const records = readTranscript(file);
    const actions = records.filter((record) => record.type === 'command');
    const replay = replayTranscript(file, adventure);
    const reproduced = new Transcript(join(directory, 'reproduced.jsonl'));
    const result = await run({
      adventure,
      policy: new ScriptedPolicy(actions.map((action) => String(action.raw))),
      maxTurns: Number(records[0]?.maxTurns),
      transcript: reproduced,
    });
    const statesAndViews = (entries: typeof records) =>
      entries.filter((record) => record.type === 'state' || record.type === 'observation');
    expect(statesAndViews(reproduced.all())).toEqual(statesAndViews(records));
    expect(records.at(-1)).toMatchObject({
      data: { outcome: result.outcome, hash: result.hash, turns: result.turns },
    });
    return { records, actions, replay };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe('roadmap outcome 9: cooperating archive agents', () => {
  it('hands the observed mount result and accession tag to the registrar on the same run', async () => {
    const { records, actions, replay } = await recordCooperation();
    const handoffIndex = records.findIndex((record) => record.type === 'handoff');
    const handoff = records[handoffIndex];
    expect(handoff).toMatchObject({
      turn: 4,
      from: 'conservator',
      to: 'registrar',
      mountCheck: 'Record the mount check',
      accessionTag: 'accession tag',
    });
    expect(records[handoffIndex - 1]).toMatchObject({
      type: 'observation',
      data: {
        room: { id: 'workshop' },
        goals: expect.arrayContaining([{ id: 'mount', text: 'Record the mount check', status: 'complete' }]),
        inventory: expect.arrayContaining([expect.objectContaining({ id: 'accession-tag' })]),
      },
    });
    const observations = records.filter((record) => record.type === 'observation');
    for (const observation of observations) {
      expect(Object.keys(observation.data as object).sort()).toEqual([
        'exits', 'goals', 'inventory', 'messages', 'room', 'turn', 'visible',
      ]);
    }
    expect(actions.slice(0, 4).every((action) => action.actor === 'conservator')).toBe(true);
    expect(actions[3]).toMatchObject({ raw: 'check mount' });
    expect(actions.slice(4).every((action) => action.actor === 'registrar')).toBe(true);
    expect(actions.slice(4).map((action) => action.raw)).toContain(`certify ${handoff?.accessionTag}`);
    expect(records[0]).toMatchObject({ provider: null, model: null, policy: 'cooperative' });
    expect(records.at(-1)).toMatchObject({
      type: 'metrics',
      data: { outcome: 'success', turns: 12, tokensUsed: 0 },
    });
    expect(replay).toMatchObject({ ok: true, steps: 12, mismatch: null, finalState: { status: 'success' } });
  });

  it('spends one shared budget across the transfer and retains a replay of the stopped run', async () => {
    const { records, actions, replay } = await recordCooperation(5);
    expect(records[0]).toMatchObject({ maxTurns: 5 });
    expect(actions.map((action) => action.actor)).toEqual([
      'conservator', 'conservator', 'conservator', 'conservator', 'registrar',
    ]);
    expect(records.at(-1)).toMatchObject({
      type: 'metrics',
      data: { outcome: 'budget_exhausted', turns: 5, tokensUsed: 0 },
    });
    expect(replay).toMatchObject({ ok: true, steps: 5, mismatch: null, finalState: { status: 'running' } });
  });

  it('refuses registrar clearance before the mount check', async () => {
    const earlySubmission = throughRecords.filter((command) =>
      command !== 'check mount' && command !== 'open exhibit',
    );
    const { result } = await recordAndReplay(earlySubmission);
    expect(result.events).toContainEqual(expect.objectContaining({
      type: 'action_failed',
      message: 'The gallery still needs the mount check before it can accept the copy.',
    }));
    expect(result.state.flags.cleared).toBe(false);
  });

  it('leaves the conservator in control when the public mount goal remains incomplete', async () => {
    const base = adventureById(archive);
    const adventure = {
      ...base,
      goals: base.goals.map((goal) => goal.id === 'mount'
        ? { ...goal, achievedWhen: [{ op: 'flag' as const, key: 'withheld_confirmation', value: true }] }
        : goal),
    };
    const { records, actions, replay } = await recordCooperation(6, adventure);
    expect(replay.finalState.flags.mount_checked).toBe(true);
    expect(records.some((record) => record.type === 'handoff')).toBe(false);
    expect(actions).toHaveLength(6);
    expect(actions.every((action) => action.actor === 'conservator')).toBe(true);
  });
});


describe('assembled roadmap acceptance', () => {
  it('plays both baseline worlds through the browser client on either side of the HTTP boundary', async () => {
    const started = await startSessionServer();
    try {
      const health = await fetch(new URL('/api/health', started.url)).then((response) => response.json());
      expect(health).toMatchObject({ ok: true, ai: null, adventures: scenarioChoices().map(({ id }) => id) });

      for (const adventureId of ['mission-impossible', 'hotfix-2-4-1']) {
        const memory = await openSession({ mode: 'memory', adventureId });
        const http = await openSession({ mode: 'http', baseUrl: started.url, adventureId });
        for (const command of goldPathFor(adventureId)) {
          const expected = await memory.send(command);
          expect(await http.send(command)).toMatchObject({
            hash: expected.hash, observation: expected.observation, status: expected.status,
          });
        }
        expect((await http.snapshot()).state.status).toBe('success');
      }
    } finally {
      await started.close();
    }
  });

  it('recounts the published QuestKit results from the full planned grid', () => {
    const { conditions, models, seeds } = questKitPlan;
    const { cells, counts, totals } = questKitGrid;
    const groups = models.flatMap(({ id }) => conditions.map((condition) => `${id}/${condition}`));
    const expected = groups.flatMap((group) =>
      Array.from({ length: seeds }, (_, index) => `${group}/${index + 1}`),
    );
    expect(cells.map(({ model, condition, seed }) => `${model}/${condition}/${seed}`).sort())
      .toEqual(expected.sort());
    expect(counts.map(({ model, condition }) => `${model}/${condition}`).sort()).toEqual(groups.sort());
    for (const group of counts) {
      const attempted = cells.filter(({ model, condition }) => model === group.model && condition === group.condition);
      expect(group.runs).toBe(attempted.length);
      expect(group.solved).toBe(attempted.filter(({ outcome }) => outcome === 'success').length);
    }
    expect(totals).toMatchObject({
      runs: cells.length,
      solved: cells.filter(({ outcome }) => outcome === 'success').length,
    });
    expect(totals).toMatchObject({ runs: 150, solved: 20 });
  });
});
