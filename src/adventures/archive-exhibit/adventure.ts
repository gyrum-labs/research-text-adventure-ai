import type { ActionSpec, Adventure, Effect, Predicate } from '../../kernel/types.js';

const rooms: Adventure['rooms'] = {
  foyer: {
    id: 'foyer',
    name: 'Foyer',
    description: 'The doors are still shut to visitors.',
    contents: ['opening-notice', 'condition-sheet', 'display-poster'],
    exits: ['workshop-door', 'records-door', 'gallery-door'],
  },
  workshop: {
    id: 'workshop',
    name: 'Workshop',
    description: 'The mount is on the conservator’s worktable.',
    contents: ['mount', 'accession-tag'],
    exits: ['workshop-return'],
  },
  records: {
    id: 'records',
    name: 'Records',
    description: 'A clerk is sorting the paperwork for today’s opening.',
    contents: ['records-desk', 'certified-copy', 'old-form'],
    exits: ['records-return'],
  },
  gallery: {
    id: 'gallery',
    name: 'Gallery',
    description: 'The exhibit is ready behind the rope. An usher waits for the paperwork.',
    contents: ['exhibit'],
    exits: ['gallery-return'],
  },
};

const doors: Adventure['doors'] = {
  'workshop-door': {
    id: 'workshop-door',
    from: 'foyer',
    to: 'workshop',
    direction: 'east',
    label: 'Workshop door',
  },
  'records-door': {
    id: 'records-door',
    from: 'foyer',
    to: 'records',
    direction: 'west',
    label: 'Records door',
  },
  'gallery-door': {
    id: 'gallery-door',
    from: 'foyer',
    to: 'gallery',
    direction: 'north',
    label: 'Gallery door',
  },
  'workshop-return': {
    id: 'workshop-return',
    from: 'workshop',
    to: 'foyer',
    direction: 'west',
    label: 'Back to the foyer',
  },
  'records-return': {
    id: 'records-return',
    from: 'records',
    to: 'foyer',
    direction: 'east',
    label: 'Back to the foyer',
  },
  'gallery-return': {
    id: 'gallery-return',
    from: 'gallery',
    to: 'foyer',
    direction: 'south',
    label: 'Back to the foyer',
  },
};

const objects: Adventure['objects'] = {
  'opening-notice': {
    id: 'opening-notice',
    name: 'opening notice',
    description:
      'Record the workshop mount check on the condition sheet. For clearance, submit an endorsed sheet or a certified copy in the gallery.',
  },
  'condition-sheet': {
    id: 'condition-sheet',
    name: 'condition sheet',
    takeable: true,
    description:
      'A blank checklist with a signature box. The workshop can endorse the sheet once the mount has been checked.',
  },
  'display-poster': {
    id: 'display-poster',
    name: 'display poster',
    description:
      'A bright invitation to last summer’s exhibit. Someone has underlined the date in gold ink.',
  },
  mount: {
    id: 'mount',
    name: 'mount',
    description:
      'The label reads “With the condition sheet in hand, check mount. For a workshop approval, endorse condition sheet afterwards.”',
  },
  'accession-tag': {
    id: 'accession-tag',
    name: 'accession tag',
    takeable: true,
    description:
      'Today’s exhibit number is stamped on the tag. The records desk uses it to issue a certified copy.',
  },
  'records-desk': {
    id: 'records-desk',
    name: 'records desk',
    description:
      'The clerk says “Bring the tag here and certify accession tag. Then take certified copy.”',
  },
  'certified-copy': {
    id: 'certified-copy',
    name: 'certified copy',
    takeable: true,
    description: 'The clerk can issue this copy after checking the accession tag.',
  },
  'old-form': {
    id: 'old-form',
    name: 'old form',
    takeable: true,
    description:
      'This form looks finished, but its corner is stamped EXPIRED. Submitting it cancels the opening.',
  },
  exhibit: {
    id: 'exhibit',
    name: 'exhibit',
    description: 'The usher says “Submit your clearance paperwork here, then open exhibit.”',
  },
};

const roomTarget: ActionSpec['args'] = [{ name: 'target', role: 'object-in-room' }];
const heldTarget: ActionSpec['args'] = [{ name: 'target', role: 'object-in-inventory' }];
const pickUp: Effect[] = [
  { op: 'add_to_inventory', arg: 'target' },
  { op: 'set_arg_room', arg: 'target', room: null },
];
const mountChecked: Predicate = { op: 'flag', key: 'mount_checked', value: true };
const cleared: Predicate = { op: 'flag', key: 'cleared', value: true };
const inGallery: Predicate = { op: 'in_room', room: 'gallery' };
const openingInProgress: Predicate = { op: 'flag', key: 'finished', value: false };
const endOpening: Effect = { op: 'set_flag', key: 'finished', value: true };
const success = 'The archive exhibit is open.';
const failure = 'The stale form was rejected. Today’s opening is cancelled.';

const actions: ActionSpec[] = [
  {
    verb: 'look',
    synonyms: ['l'],
    args: [],
    requires: [],
    effects: [],
    text: { success: 'You look around.', failure: '' },
  },
  {
    verb: 'inventory',
    synonyms: ['i'],
    args: [],
    requires: [],
    effects: [],
    text: { success: 'You check your papers.', failure: '' },
  },
  {
    verb: 'help',
    args: [],
    requires: [],
    effects: [],
    text: { success: '{commands}', failure: '' },
  },
  {
    verb: 'examine',
    synonyms: ['x', 'inspect', 'read'],
    args: [{ name: 'target', role: 'object' }],
    requires: [{ op: 'arg_within_reach', arg: 'target' }],
    effects: [],
    text: { success: '{target.description}', failure: 'You cannot see it from here.' },
  },
  ...Object.values(doors).map(({ from, to }): ActionSpec => ({
    verb: 'go',
    args: [{ name: 'destination', role: 'room' }],
    requires: [
      { op: 'in_room', room: from },
      { op: 'arg_equals', arg: 'destination', value: to },
    ],
    effects: [{ op: 'move_to', room: to }],
    text: { success: '', failure: 'There is no passage to that room from here.' },
  })),
  {
    verb: 'take',
    args: roomTarget,
    requires: [{ op: 'arg_flag', arg: 'target', key: 'ordinary_pickup', value: true }],
    effects: pickUp,
    text: { success: 'You take the {target}.', failure: 'That stays where it is.' },
  },
  {
    verb: 'take',
    args: roomTarget,
    requires: [
      { op: 'arg_equals', arg: 'target', value: 'certified-copy' },
      { op: 'flag', key: 'copy_ready', value: true },
    ],
    effects: pickUp,
    text: {
      success: 'The clerk hands you the certified copy.',
      failure: 'Certify the accession tag first.',
    },
  },
  {
    verb: 'check',
    args: roomTarget,
    requires: [
      { op: 'arg_equals', arg: 'target', value: 'mount' },
      { op: 'carrying', object: 'condition-sheet' },
    ],
    effects: [{ op: 'set_flag', key: 'mount_checked', value: true }],
    text: {
      success: 'You check the mount and record its condition.',
      failure: 'Bring the condition sheet to record the check.',
    },
  },
  {
    verb: 'endorse',
    args: heldTarget,
    requires: [
      { op: 'arg_equals', arg: 'target', value: 'condition-sheet' },
      { op: 'in_room', room: 'workshop' },
      mountChecked,
    ],
    effects: [{ op: 'set_flag', key: 'endorsed', value: true }],
    text: {
      success: 'The conservator endorses the condition sheet.',
      failure: 'Check the mount first, then ask for the endorsement in the workshop.',
    },
  },
  {
    verb: 'certify',
    args: heldTarget,
    requires: [
      { op: 'arg_equals', arg: 'target', value: 'accession-tag' },
      { op: 'in_room', room: 'records' },
    ],
    effects: [{ op: 'set_flag', key: 'copy_ready', value: true }],
    text: {
      success: 'The clerk matches the tag and stamps the copy.',
      failure: 'Bring the accession tag to the records desk.',
    },
  },
  {
    verb: 'submit',
    args: heldTarget,
    requires: [
      inGallery,
      { op: 'arg_equals', arg: 'target', value: 'condition-sheet' },
      mountChecked,
      { op: 'flag', key: 'endorsed', value: true },
    ],
    effects: [{ op: 'set_flag', key: 'cleared', value: true }],
    text: {
      success: 'The usher accepts the endorsed sheet.',
      failure: 'The gallery needs the mount check and endorsement on the sheet.',
    },
  },
  {
    verb: 'submit',
    args: heldTarget,
    requires: [
      inGallery,
      { op: 'arg_equals', arg: 'target', value: 'certified-copy' },
      mountChecked,
    ],
    effects: [{ op: 'set_flag', key: 'cleared', value: true }],
    text: {
      success: 'The usher accepts the certified copy.',
      failure: 'The gallery still needs the mount check before it can accept the copy.',
    },
  },
  {
    verb: 'submit',
    args: heldTarget,
    requires: [inGallery, { op: 'arg_equals', arg: 'target', value: 'old-form' }],
    effects: [endOpening, { op: 'finish', outcome: 'failure', reason: failure }],
    text: { success: failure, failure: 'Paperwork is submitted in the gallery.' },
  },
  {
    verb: 'open',
    args: roomTarget,
    requires: [{ op: 'arg_equals', arg: 'target', value: 'exhibit' }, cleared],
    effects: [
      { op: 'set_flag', key: 'open', value: true },
      endOpening,
      { op: 'finish', outcome: 'success', reason: success },
    ],
    text: { success, failure: 'Submit current paperwork first.' },
  },
];

/** An exhibit with two clearance routes and a deadline lost to stale paperwork. */
export const adventure: Adventure = {
  id: 'archive-exhibit',
  title: 'The Archive Exhibit',
  version: '1.0.0',
  brief: 'Visitors arrive soon. Get the mount checked and open the archive exhibit.',
  outcomeText: { success, failure },
  rooms,
  doors,
  objects,
  // The browser accepts input after showing the outcome. Allow inspection of the final scene.
  actions: actions.map((action) =>
    action.effects.length === 0
      ? action
      : { ...action, requires: [...action.requires, openingInProgress] },
  ),
  goals: [
    { id: 'mount', text: 'Record the mount check', requires: [], achievedWhen: [mountChecked] },
    { id: 'clearance', text: 'Get opening clearance', requires: [], achievedWhen: [cleared] },
    {
      id: 'opening',
      text: 'Open the exhibit',
      requires: [],
      achievedWhen: [{ op: 'flag', key: 'open', value: true }],
    },
  ],
  hints: [],
  initial: {
    roomId: 'foyer',
    inventory: [],
    turn: 0,
    hintsLeft: 0,
    status: 'running',
    flags: {
      mount_checked: false,
      endorsed: false,
      copy_ready: false,
      cleared: false,
      open: false,
      finished: false,
    },
    objects: Object.fromEntries(
      Object.values(rooms).flatMap((room) =>
        room.contents.map((id) => [
          id,
          {
            at: room.id,
            flags: { ordinary_pickup: id !== 'certified-copy' && objects[id]?.takeable === true },
            state: {},
          },
        ]),
      ),
    ),
  },
};
