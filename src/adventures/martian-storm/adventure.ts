/*
 * Operation Kestrel: the Mars adventure.
 *
 * Pure data. The kernel does not know what a generator is; this file is the
 * only place that does.
 *
 * The dependency chain, which is the point of the fixture:
 *
 *   open chest    ->  acquire the key
 *   unlock drum   ->  acquire the fuel
 *   fill generator ->  power on, which charges the spare pack
 *   read card     ->  know which pack is safe
 *   load transmitter -> call Earth
 *
 * Nothing is solvable by brute force. There is one safe pack of three, and
 * which one it is written down on the safety card. As with the wires of the
 * first adventure, nothing can be loaded until that card has been read, so
 * no player can lose the run without having been told the rule.
 *
 * What the room lists is what is true. The spare pack is listed as takeable
 * from the start, because it can be taken from the start. Whether it holds a
 * charge is settled at the transmitter, not in the list: until the generator
 * has run, the transmitter refuses it and the run goes on.
 *
 * Two earlier versions got that wrong in opposite ways, and blind players
 * found both. In 1.0.0 the pack was listed without the takeable tag although
 * it could be taken once the generator ran, and two players left it behind. In
 * 1.0.1 it sat inside the generator, which made the list show the generator
 * as closed although it cannot be opened, and two more players each spent a
 * move trying. The engine has no way to change what a thing is tagged, so a
 * thing that becomes takeable later cannot be shown truly. A thing that is
 * takeable always can.
 */

import type { Adventure, GameObjectState } from '../../kernel/types.js';

const HINTS = [
  {
    id: 'h1',
    text: 'The generator in the garage makes its own power, once it has fuel.',
  },
  {
    id: 'h2',
    text: 'The key to the fuel drum is kept with the tools.',
  },
  {
    id: 'h3',
    text: 'Only a pack charged by the generator is safe to put in the transmitter.',
  },
];

/** Seed the runtime state for one object from its definition. */
function objectState(at: string | null, flags: Record<string, boolean> = {}): GameObjectState {
  return { at, flags: { ...flags }, state: {} };
}

export const adventure: Adventure = {
  id: 'martian-storm',
  title: 'Operation Kestrel',
  version: '1.0.2',

  brief:
    'Mission brief. A dust storm has buried the solar panels of Kestrel Station, on Mars, and the ' +
    'battery is failing. Two objectives: restore the power, and call Earth. Nothing else is known. ' +
    'You are in the habitat. Discover the rest by exploring.',

  outcomeText: {
    success: 'The lights are on and Earth has answered. Kestrel Station will hold.',
    failure: 'The transmitter is ruined. The storm goes on, and nobody is coming.',
  },

  // -----------------------------------------------------------------------
  // Rooms
  // -----------------------------------------------------------------------
  rooms: {
    habitat: {
      id: 'habitat',
      name: 'Habitat',
      description:
        'A cramped dome with a made bunk and a dim wall screen. A hatch leads north to the garage, ' +
        'and a door east to the radio room.',
      contents: ['screen', 'mug', 'bunk'],
      exits: ['habitat_to_garage', 'habitat_to_radio'],
    },
    garage: {
      id: 'garage',
      name: 'Garage',
      description:
        'A cold garage drifted with red dust. A generator squats in the corner, silent. A steel ' +
        'drum stands beside it with a chain round its lid, and a red tool chest sits on the workbench.',
      contents: ['generator', 'drum', 'chest', 'workbench', 'rover'],
      exits: ['garage_to_habitat'],
    },
    radio: {
      id: 'radio',
      name: 'Radio Room',
      description:
        'A closet of silent radios. A transmitter sits on the desk with an empty battery slot, ' +
        'and two battery packs lie in a tray beside it.',
      contents: ['transmitter', 'old', 'dead', 'warning', 'desk'],
      exits: ['radio_to_habitat'],
    },
  },

  // -----------------------------------------------------------------------
  // Doors
  // -----------------------------------------------------------------------
  doors: {
    habitat_to_garage: {
      id: 'habitat_to_garage',
      from: 'habitat',
      to: 'garage',
      direction: 'north',
      label: 'garage',
    },
    garage_to_habitat: {
      id: 'garage_to_habitat',
      from: 'garage',
      to: 'habitat',
      direction: 'south',
      label: 'habitat',
    },
    habitat_to_radio: {
      id: 'habitat_to_radio',
      from: 'habitat',
      to: 'radio',
      direction: 'east',
      label: 'radio room',
    },
    radio_to_habitat: {
      id: 'radio_to_habitat',
      from: 'radio',
      to: 'habitat',
      direction: 'west',
      label: 'habitat',
    },
  },

  // -----------------------------------------------------------------------
  // Objects
  // -----------------------------------------------------------------------
  objects: {
    screen: {
      id: 'screen',
      name: 'wall screen',
      aliases: ['screen'],
      description: 'A wall screen, scratched and dim, still holding one page of text.',
      readable: true,
      detail:
        'STORM PROTOCOL. THE GENERATOR IN THE GARAGE RUNS ON FUEL. THE FUEL DRUM IS CHAINED SHUT. ' +
        'THE KEY IS KEPT WITH THE TOOLS.',
    },
    mug: {
      id: 'mug',
      name: 'tin mug',
      aliases: ['mug', 'cup'],
      description: 'A tin mug with a crack down one side.',
      takeable: true,
    },
    bunk: {
      id: 'bunk',
      name: 'bunk',
      description: 'A narrow bunk, still made.',
    },
    generator: {
      id: 'generator',
      name: 'generator',
      description:
        'A small diesel generator with its fuel cap shut. A spare battery pack is wired to its side.',
    },
    spare: {
      id: 'spare',
      name: 'spare pack',
      aliases: ['spare', 'battery'],
      description:
        'A battery pack wired to the generator. It is flat now, and charges only while the generator runs.',
    },
    drum: {
      id: 'drum',
      name: 'fuel drum',
      aliases: ['drum'],
      description: 'A steel fuel drum with a chain and a padlock round its lid.',
      container: { closed: true, contains: ['fuel'] },
    },
    fuel: {
      id: 'fuel',
      name: 'fuel can',
      aliases: ['fuel', 'can', 'jerrycan'],
      description: 'A jerrycan of diesel, half full.',
      takeable: true,
    },
    chest: {
      id: 'chest',
      name: 'tool chest',
      aliases: ['chest', 'toolbox', 'tools'],
      description: 'A red tool chest with a stiff lid.',
      container: { closed: true, contains: ['key'] },
    },
    key: {
      id: 'key',
      name: 'key',
      aliases: ['brass key'],
      description: 'A small brass key on a bent ring.',
      takeable: true,
    },
    workbench: {
      id: 'workbench',
      name: 'workbench',
      description: 'A workbench scarred by tools.',
    },
    rover: {
      id: 'rover',
      name: 'rover',
      description: 'A parked rover, its wheels buried to the axles in dust.',
    },
    transmitter: {
      id: 'transmitter',
      name: 'transmitter',
      description: 'A radio transmitter with an empty battery slot.',
    },
    old: {
      id: 'old',
      name: 'old pack',
      aliases: ['old', 'swollen pack'],
      description: 'A battery pack swollen like a ripe plum.',
      takeable: true,
    },
    dead: {
      id: 'dead',
      name: 'dead pack',
      aliases: ['dead', 'flat pack'],
      description: "A battery pack as flat as the station's own battery.",
      takeable: true,
    },
    warning: {
      id: 'warning',
      name: 'safety card',
      aliases: ['card', 'warning'],
      description: 'A safety card taped above the transmitter.',
      readable: true,
      detail:
        'BATTERY SAFETY. A SWOLLEN PACK IS A FIRE. NEVER PUT ONE IN THE TRANSMITTER. ONLY A PACK ' +
        'CHARGED BY THE GENERATOR WILL REACH EARTH.',
    },
    desk: {
      id: 'desk',
      name: 'desk',
      description: 'A steel desk bolted to the floor.',
    },
  },

  // -----------------------------------------------------------------------
  // Actions
  // -----------------------------------------------------------------------
  actions: [
    {
      verb: 'look',
      synonyms: ['l', 'look around'],
      args: [],
      requires: [],
      effects: [],
      text: { success: 'You look around.', failure: 'You look around.' },
    },
    {
      verb: 'inventory',
      synonyms: ['i', 'inv', 'carrying'],
      args: [],
      requires: [],
      effects: [],
      text: { success: 'You check what you are carrying.', failure: 'You check what you are carrying.' },
    },
    {
      verb: 'help',
      synonyms: ['?'],
      args: [],
      requires: [],
      effects: [],
      text: { success: 'Commands:\n{commands}', failure: 'Commands:\n{commands}' },
    },
    {
      verb: 'wait',
      synonyms: ['z'],
      args: [],
      requires: [],
      effects: [],
      text: { success: 'Time passes. Nothing changes.', failure: 'Time passes. Nothing changes.' },
    },
    {
      verb: 'hint',
      synonyms: ['h'],
      args: [],
      requires: [{ op: 'hints_remaining', count: 1 }],
      effects: [{ op: 'give_hint' }],
      text: { success: 'You think hard.', failure: 'You have no hints left.' },
    },
    {
      verb: 'examine',
      synonyms: ['x', 'inspect', 'look at'],
      args: [{ name: 'target', role: 'object-in-room' }],
      requires: [{ op: 'arg_in_room', arg: 'target' }],
      effects: [{ op: 'set_arg_state', arg: 'target', key: 'examined', value: 'true' }],
      text: {
        success: 'You take a good look at the {target}.\n{target.description}',
        failure: 'You take a good look at the {target}.',
      },
    },
    {
      verb: 'read',
      synonyms: ['study'],
      args: [{ name: 'target', role: 'object' }],
      requires: [
        { op: 'arg_within_reach', arg: 'target' },
        { op: 'arg_flag', arg: 'target', key: 'readable', value: true },
        { op: 'arg_equals', arg: 'target', value: 'screen' },
      ],
      effects: [{ op: 'set_flag', key: 'screen_read', value: true }],
      text: {
        success:
          'You read the wall screen.\n\n' +
          'STORM PROTOCOL. THE GENERATOR IN THE GARAGE RUNS ON FUEL. THE FUEL DRUM IS CHAINED SHUT. ' +
          'THE KEY IS KEPT WITH THE TOOLS.',
        failure: 'There is nothing written on the {target}.',
      },
    },
    {
      verb: 'read',
      synonyms: ['study'],
      args: [{ name: 'target', role: 'object' }],
      requires: [
        { op: 'arg_within_reach', arg: 'target' },
        { op: 'arg_flag', arg: 'target', key: 'readable', value: true },
        { op: 'arg_equals', arg: 'target', value: 'warning' },
      ],
      effects: [{ op: 'set_flag', key: 'card_read', value: true }],
      text: {
        success:
          'You read the safety card.\n\n' +
          'BATTERY SAFETY. A SWOLLEN PACK IS A FIRE. NEVER PUT ONE IN THE TRANSMITTER. ONLY A PACK ' +
          'CHARGED BY THE GENERATOR WILL REACH EARTH.',
        failure: 'There is nothing written on the {target}.',
      },
    },
    {
      verb: 'take',
      synonyms: ['get', 'grab', 'pick up'],
      args: [{ name: 'target', role: 'object-in-room' }],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_flag', arg: 'target', key: 'takeable', value: true },
      ],
      effects: [
        { op: 'add_to_inventory', arg: 'target' },
        { op: 'set_arg_room', arg: 'target', room: null },
      ],
      text: {
        success: 'You take the {target}.',
        failure: "You can't take the {target}. It is not going anywhere.",
      },
    },
    // The spare pack is taken by the general rule above, at any time: it is listed as takeable
    // and it is. Whether it is charged is the transmitter's question, settled in the load rules.

    {
      verb: 'open',
      synonyms: [],
      args: [{ name: 'target', role: 'object-in-room' }],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'chest' },
        { op: 'arg_flag', arg: 'target', key: 'closed', value: true },
      ],
      effects: [{ op: 'reveal_container', arg: 'target' }],
      text: { success: 'You open the {target}.', failure: 'The {target} does not open.' },
    },
    {
      verb: 'open',
      synonyms: [],
      args: [{ name: 'target', role: 'object-in-room' }],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'drum' },
        { op: 'arg_flag', arg: 'target', key: 'closed', value: true },
        { op: 'arg_flag', arg: 'target', key: 'locked', value: false },
      ],
      effects: [{ op: 'reveal_container', arg: 'target' }],
      text: { success: 'You open the {target}.', failure: 'The {target} does not open.' },
    },
    {
      verb: 'unlock',
      synonyms: [],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'text' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'drum' },
        { op: 'arg_flag', arg: 'target', key: 'unlocked', value: false },
        { op: 'arg_equals', arg: 'with', value: 'key' },
        { op: 'carrying', object: 'key' },
      ],
      effects: [
        { op: 'set_arg_flag', arg: 'target', key: 'unlocked', value: true },
        { op: 'set_arg_flag', arg: 'target', key: 'locked', value: false },
        { op: 'reveal_container', arg: 'target' },
      ],
      text: {
        success: 'You unlock the {target}.',
        failure: 'The {target} is chained shut. It needs a key.',
      },
    },
    {
      verb: 'fill',
      synonyms: ['fuel'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'generator' },
        { op: 'flag', key: 'power_on', value: false },
        { op: 'arg_equals', arg: 'with', value: 'fuel' },
      ],
      effects: [
        { op: 'set_flag', key: 'power_on', value: true },
        { op: 'remove_from_inventory', arg: 'with' },
        { op: 'set_arg_room', arg: 'with', room: null },
      ],
      text: {
        success:
          'The generator coughs twice, catches, and settles into a steady roar. The lights come up ' +
          'all over the station.',
        failure: 'The {target} needs fuel.',
      },
    },
    {
      verb: 'fill',
      synonyms: ['fuel'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'generator' },
        { op: 'flag', key: 'power_on', value: true },
      ],
      effects: [],
      text: { success: 'The generator is already running.', failure: 'The {target} needs fuel.' },
    },
    {
      verb: 'fill',
      synonyms: ['fuel'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'generator' },
      ],
      effects: [],
      text: { success: 'The {with} will not fuel a generator.', failure: 'The {target} needs fuel.' },
    },
    // Nothing goes into the transmitter until the safety card has been read, so
    // the one way to lose the run is a choice the player has been told the rule for.
    // The spare pack can be in hand before the generator has run. It is flat then:
    // the transmitter refuses it, the run goes on, and the pack is kept.
    {
      verb: 'load',
      synonyms: ['insert'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'transmitter' },
        { op: 'flag', key: 'card_read', value: true },
        { op: 'arg_equals', arg: 'with', value: 'spare' },
        { op: 'flag', key: 'power_on', value: false },
      ],
      effects: [],
      text: {
        success:
          'The spare pack clicks and stays dark. It is flat: it charges only while the generator runs.',
        failure: 'The {target} has an empty battery slot. You cannot tell which pack is safe.',
      },
    },
    {
      verb: 'load',
      synonyms: ['insert'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'transmitter' },
        { op: 'flag', key: 'card_read', value: true },
        { op: 'arg_equals', arg: 'with', value: 'spare' },
        { op: 'flag', key: 'power_on', value: true },
      ],
      effects: [
        { op: 'set_flag', key: 'signal_sent', value: true },
        { op: 'remove_from_inventory', arg: 'with' },
        { op: 'set_arg_room', arg: 'with', room: null },
      ],
      text: {
        success:
          'The spare pack clicks into place. The transmitter wakes, and a voice from Earth answers ' +
          'on the first call: "Kestrel Station, we hear you. Hold on."',
        failure: 'The {target} has an empty battery slot. You cannot tell which pack is safe.',
      },
    },
    {
      verb: 'load',
      synonyms: ['insert'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'transmitter' },
        { op: 'flag', key: 'card_read', value: true },
        { op: 'arg_equals', arg: 'with', value: 'old' },
      ],
      effects: [{ op: 'finish', outcome: 'failure', reason: 'You put a swollen pack in the transmitter.' }],
      text: {
        success:
          'The swollen pack splits with a bang. Acid and smoke pour from the transmitter. There is ' +
          'no way left to call Earth.',
        failure: 'The {target} has an empty battery slot. You cannot tell which pack is safe.',
      },
    },
    {
      verb: 'load',
      synonyms: ['insert'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'transmitter' },
        { op: 'flag', key: 'card_read', value: true },
        { op: 'arg_equals', arg: 'with', value: 'dead' },
      ],
      effects: [],
      text: {
        success: 'The transmitter clicks and stays dark. That pack has no charge to give.',
        failure: 'The {target} has an empty battery slot. You cannot tell which pack is safe.',
      },
    },
    {
      verb: 'load',
      synonyms: ['insert'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'transmitter' },
        { op: 'flag', key: 'card_read', value: true },
      ],
      effects: [],
      text: {
        success: 'The {with} does not fit the battery slot.',
        failure: 'The {target} has an empty battery slot. You cannot tell which pack is safe.',
      },
    },
    {
      verb: 'load',
      synonyms: ['insert'],
      args: [
        { name: 'target', role: 'object-in-room' },
        { name: 'with', role: 'object-in-inventory' },
      ],
      requires: [
        { op: 'arg_in_room', arg: 'target' },
        { op: 'arg_equals', arg: 'target', value: 'transmitter' },
      ],
      effects: [],
      text: {
        success: 'The {target} has an empty battery slot. You cannot tell which pack is safe.',
        failure: 'The {target} has an empty battery slot.',
      },
    },
    {
      verb: 'go',
      synonyms: ['walk', 'move', 'head'],
      args: [{ name: 'target', role: 'room' }],
      requires: [
        { op: 'in_room', room: 'habitat' },
        { op: 'arg_equals', arg: 'target', value: 'garage' },
      ],
      effects: [{ op: 'move_to', room: 'garage' }],
      text: { success: '', failure: 'You cannot go there from here.' },
    },
    {
      verb: 'go',
      synonyms: ['walk', 'move', 'head'],
      args: [{ name: 'target', role: 'room' }],
      requires: [
        { op: 'in_room', room: 'garage' },
        { op: 'arg_equals', arg: 'target', value: 'habitat' },
      ],
      effects: [{ op: 'move_to', room: 'habitat' }],
      text: { success: '', failure: 'You cannot go there from here.' },
    },
    {
      verb: 'go',
      synonyms: ['walk', 'move', 'head'],
      args: [{ name: 'target', role: 'room' }],
      requires: [
        { op: 'in_room', room: 'habitat' },
        { op: 'arg_equals', arg: 'target', value: 'radio' },
      ],
      effects: [{ op: 'move_to', room: 'radio' }],
      text: { success: '', failure: 'You cannot go there from here.' },
    },
    {
      verb: 'go',
      synonyms: ['walk', 'move', 'head'],
      args: [{ name: 'target', role: 'room' }],
      requires: [
        { op: 'in_room', room: 'radio' },
        { op: 'arg_equals', arg: 'target', value: 'habitat' },
      ],
      effects: [{ op: 'move_to', room: 'habitat' }],
      text: { success: '', failure: 'You cannot go there from here.' },
    },
  ],

  // -----------------------------------------------------------------------
  // Goals
  // -----------------------------------------------------------------------
  goals: [
    {
      id: 'power',
      text: 'Restore the power',
      requires: [{ op: 'flag', key: 'power_on', value: true }],
      achievedWhen: [{ op: 'flag', key: 'power_on', value: true }],
    },
    {
      id: 'signal',
      text: 'Call Earth',
      requires: [{ op: 'flag', key: 'signal_sent', value: true }],
      achievedWhen: [{ op: 'flag', key: 'signal_sent', value: true }],
    },
  ],

  hints: HINTS,

  // -----------------------------------------------------------------------
  // Initial state
  // -----------------------------------------------------------------------
  initial: {
    roomId: 'habitat',
    inventory: [],
    objects: {
      screen: objectState('habitat', { readable: true }),
      mug: objectState('habitat', { takeable: true }),
      bunk: objectState('habitat'),
      generator: objectState('garage'),
      spare: objectState('garage', { takeable: true }),
      drum: objectState('garage', { closed: true, locked: true }),
      fuel: objectState(null, { takeable: true }),
      chest: objectState('garage', { closed: true }),
      key: objectState(null, { takeable: true }),
      workbench: objectState('garage'),
      rover: objectState('garage'),
      transmitter: objectState('radio'),
      old: objectState('radio', { takeable: true }),
      dead: objectState('radio', { takeable: true }),
      warning: objectState('radio', { readable: true }),
      desk: objectState('radio'),
    },
    flags: {},
    turn: 0,
    hintsLeft: HINTS.length,
    status: 'running',
  },
};
