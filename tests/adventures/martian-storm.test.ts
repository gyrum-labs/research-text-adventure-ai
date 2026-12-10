import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/kernel/types.js';
import { parseCommand } from '../../src/kernel/parser.js';
import { reduce } from '../../src/kernel/reduce.js';
import { buildObservation } from '../../src/kernel/observation.js';
import { reachable, shortestWinningPath } from '../../src/runner/oracle.js';
import { RandomPolicy } from '../../src/agents/random.js';
import { DEFAULT_MAX_TURNS, run } from '../../src/runner/run.js';
import { adventure } from '../../src/adventures/martian-storm/adventure.js';
import { GOLD_PATH } from '../../src/adventures/martian-storm/gold-path.js';

const TO_THE_TRANSMITTER = [
  'go garage',
  'open chest',
  'take key',
  'unlock drum with key',
  'take fuel',
  'fill generator with fuel',
  'take spare',
  'go habitat',
  'go radio',
];

function playThrough(commands: string[]): { state: GameState; messages: string[] } {
  let state = structuredClone(adventure.initial);
  const messages: string[] = [];
  for (const raw of commands) {
    const parsed = parseCommand(adventure, state, raw);
    if (!parsed.ok) throw new Error(`the route did not parse: ${raw} (${parsed.message})`);
    const step = reduce(adventure, state, parsed.command);
    state = step.state;
    messages.push(...step.events.flatMap((event) => (event.type === 'action_succeeded' ? [event.message] : [])));
  }
  return { state, messages };
}

/** Whether a command is accepted from this state and reports that it succeeded. */
function succeeds(state: GameState, raw: string): boolean {
  const parsed = parseCommand(adventure, state, raw);
  if (!parsed.ok) return false;
  return reduce(adventure, state, parsed.command).events.some((event) => event.type === 'action_succeeded');
}

describe('the adventure', () => {
  it('loads and validates', () => {
    expect(adventure.id).toBe('martian-storm');
    expect(adventure.version).toBe('1.0.2');
    expect(adventure.goals).toHaveLength(2);
    expect(adventure.hints.length).toBeGreaterThan(0);
  });

  it('gives the agent a brief that names the objectives and not the method', () => {
    const brief = adventure.brief.toLowerCase();
    expect(brief).toContain('power');
    expect(brief).toContain('earth');
    expect(brief).toContain('mars');
    // The method must not be in the brief.
    for (const word of ['generator', 'fuel', 'drum', 'key', 'chest', 'pack', 'card', 'transmitter', 'radio room']) {
      expect(brief, `the brief gives away "${word}"`).not.toContain(word);
    }
  });

  it('is won by the gold path, in eleven commands, with both objectives done', () => {
    const { state, messages } = playThrough(GOLD_PATH);
    expect(state.status).toBe('success');
    expect(state.turn).toBe(11);
    expect(state.flags['power_on']).toBe(true);
    expect(state.flags['signal_sent']).toBe(true);
    expect(messages.at(-1)).toContain('we hear you');
  });

  it(
    'has a gold path that is the shortest winning route',
    () => {
      const shortest = shortestWinningPath(adventure, { maxDepth: 12 });
      expect(shortest.exhausted).toBe(false);
      expect(shortest.path.length).toBe(GOLD_PATH.length);
    },
    60_000,
  );

  it('cannot be won with the swollen pack', () => {
    const { state } = playThrough([...TO_THE_TRANSMITTER, 'read safety card', 'take old pack', 'load transmitter with old pack']);
    expect(state.status).toBe('failure');
  });

  it('cannot be won with the dead pack, and that does not end the run', () => {
    const { state } = playThrough([...TO_THE_TRANSMITTER, 'read safety card', 'take dead pack', 'load transmitter with dead pack']);
    expect(state.status).toBe('running');
    expect(state.flags['signal_sent']).toBeUndefined();
  });

  it('refuses to load any pack before the safety card is read, without ending the run', () => {
    const { state } = playThrough([
      ...TO_THE_TRANSMITTER,
      'take old pack',
      'load transmitter with old pack',
      'load transmitter with spare',
    ]);
    expect(state.status).toBe('running');
    expect(state.flags['signal_sent']).toBeUndefined();
  });

  it('lists the spare pack as takeable from the start, and it can be taken from the start', () => {
    const spare = buildObservation(adventure, playThrough(['go garage']).state).visible.find((object) => object.id === 'spare');
    expect(spare?.takeable).toBe(true);
    const { state } = playThrough(['go garage', 'take spare pack']);
    expect(state.inventory).toContain('spare');
  });

  it('shows the generator with no tag, because it cannot be opened', () => {
    // Version 1.0.1 kept the pack inside the generator, so the list showed the generator as
    // closed. Two blind players each spent a move trying to open it.
    const { state } = playThrough(['go garage']);
    const generator = buildObservation(adventure, state).visible.find((object) => object.id === 'generator');
    expect(generator?.container).toBeUndefined();
    expect(generator?.takeable).toBe(false);
    expect(generator?.readable).toBeUndefined();
    const after = playThrough(['go garage', 'open generator']).state;
    expect(after.status).toBe('running');
    expect(after.objects['generator']?.flags).toEqual({});
  });

  it('shows, in every room at the start, only tags that a player can act on', () => {
    // The list is where a player learns what can be done. A tag is a promise: takeable means
    // it can be taken, readable means it can be read, closed means it can be opened. A locked
    // thing promises only that a key exists for it.
    for (const room of Object.keys(adventure.rooms)) {
      const state: GameState = { ...structuredClone(adventure.initial), roomId: room };
      const visible = buildObservation(adventure, state).visible;
      for (const object of visible) {
        if (object.takeable === true) {
          expect(succeeds(state, `take ${object.name}`), `${room}: ${object.name} is shown takeable`).toBe(true);
        }
        if (object.readable === true) {
          expect(succeeds(state, `read ${object.name}`), `${room}: ${object.name} is shown readable`).toBe(true);
        }
        if (object.container !== undefined && !object.container.open && !object.container.locked) {
          expect(succeeds(state, `open ${object.name}`), `${room}: ${object.name} is shown closed`).toBe(true);
        }
      }
    }
  });

  it('refuses a flat spare pack at the transmitter, and the run goes on with the pack kept', () => {
    const route = ['go garage', 'take spare pack', 'go habitat', 'go radio', 'read safety card'];
    const { state, messages } = playThrough([...route, 'load transmitter with spare pack']);
    expect(state.status).toBe('running');
    expect(state.flags['signal_sent']).toBeUndefined();
    expect(state.inventory).toContain('spare');
    expect(messages.at(-1)).toContain('It is flat');
  });

  it('charges a spare pack that was taken early, once the generator has run', () => {
    const { state } = playThrough([
      'go garage',
      'take spare pack',
      'open chest',
      'take key',
      'unlock drum with key',
      'take fuel',
      'fill generator with fuel',
      'go habitat',
      'go radio',
      'read safety card',
      'load transmitter with spare pack',
    ]);
    expect(state.status).toBe('success');
  });

  it('keeps the fuel drum shut without the key', () => {
    const { state } = playThrough(['go garage', 'open drum']);
    expect(state.status).toBe('running');
    expect(state.objects['drum']?.flags['unlocked']).toBeUndefined();
    expect(state.objects['fuel']?.at).toBeNull();
  });

  it('can be played by directions and by short names, as a person would type', () => {
    const { state } = playThrough([
      'go north',
      'open toolbox',
      'take brass key',
      'unlock fuel drum with key',
      'take fuel',
      'fuel generator with fuel',
      'take spare',
      'go south',
      'go east',
      'read card',
      'insert transmitter with battery',
    ]);
    expect(state.status).toBe('success');
  });

  it(
    'has no unreachable rooms',
    () => {
      const found = reachable(adventure);
      expect(found.exhausted).toBe(false);
      expect([...found.rooms].sort()).toEqual([...Object.keys(adventure.rooms)].sort());
    },
    60_000,
  );

  it(
    'puts every object somewhere reachable',
    () => {
      const found = reachable(adventure);
      expect(found.exhausted).toBe(false);
      for (const id of Object.keys(adventure.objects)) {
        expect(found.objects.has(id), `${id} is never reachable`).toBe(true);
      }
    },
    60_000,
  );
});

describe('the random policy', () => {
  it('fails every time, over twenty seeds', async () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const result = await run({
        adventure,
        policy: new RandomPolicy(adventure, seed),
        maxTurns: 30,
      });
      expect(result.outcome, `seed ${seed} should not win`).not.toBe('success');
    }
  }, 60_000);
});

describe('the turn budget', () => {
  it('leaves room to explore: the gold path is well inside the default budget', () => {
    expect(DEFAULT_MAX_TURNS).toBeGreaterThanOrEqual(20);
    expect(GOLD_PATH.length).toBeLessThanOrEqual(DEFAULT_MAX_TURNS / 2);
  });
});
