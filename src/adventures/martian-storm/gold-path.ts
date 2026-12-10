/*
 * The gold path: the shortest winning route, eleven commands.
 *
 * This is the denominator for every efficiency measurement, and the upper
 * bound the scripted policy should reach. The BFS oracle in
 * `tests/adventures/martian-storm.test.ts` proves that eleven is the
 * shortest, so the number is measured rather than asserted.
 */

export const GOLD_PATH: string[] = [
  'go garage',
  'open chest',
  'take key',
  'unlock drum with key',
  'take fuel',
  'fill generator with fuel',
  'take spare',
  'go habitat',
  'go radio',
  'read safety card',
  'load transmitter with spare',
];
