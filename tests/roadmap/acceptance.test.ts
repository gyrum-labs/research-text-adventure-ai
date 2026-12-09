import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adventureById } from '../../src/adventures/index.js';
import { ScriptedPolicy } from '../../src/agents/scripted.js';
import { replayTranscript } from '../../src/runner/replay.js';
import { run } from '../../src/runner/run.js';
import { Transcript } from '../../src/runner/transcript.js';
import { openSession } from '../../src/web/client.js';
import { scenarioChoices } from '../../src/web/scenario.js';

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
