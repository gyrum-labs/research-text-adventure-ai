/*
 * The staff command: a second way to play the one engine (warp#23492).
 *
 * A staff member is a model with a shell in a folder of its own. This command
 * is its only door into the game: one invocation sends exactly one move to
 * the server, which holds the true state, and prints what happened. The
 * command itself carries no adventure data — it speaks to the server's staff
 * routes with a raw fetch, never a bundled world.
 *
 * What the staff member may see is drawn into its folder as read-only files
 * — the room, the pocket, the objectives — redrawn after every move. Reading
 * them costs nothing; only a move costs a move. The folder also holds the
 * session pointer, so a move needs nothing but the folder and the command.
 * No file in the folder contains the hidden state or anything about the
 * solution: everything written here came through the public observation.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Observation } from '../kernel/types.js';

/** What the staff door answers: the public view, the shift's budget, and — on the first call — the brief and the world's own help. */
export interface StaffView {
  id: string;
  adventureId: string;
  version?: string;
  brief?: string;
  help?: string;
  raw?: string;
  parsed?: boolean;
  message?: string | null;
  messages?: string[];
  observation: Observation;
  status: string;
  movesUsed: number;
  movesLeft: number;
}

/** The session pointer every move in the folder goes through. */
interface StaffSessionFile {
  id: string;
  adventureId: string;
  url: string;
}

const SESSION_FILE = '.staff-session.json';

/** A token that names a path: absolute, or climbing out of the folder. The same refusal the server makes, applied before anything is sent. */
export function isPathLikeCommand(command: string): boolean {
  return /(^|\s)(\.\.|\/)/.test(command);
}

function trimUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

async function readStaffBody(response: Response): Promise<StaffView> {
  const body = (await response.json()) as StaffView & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? `the staff server answered ${response.status}`);
  }
  return body;
}

/** Draw the public view as the office files: the room, the pocket, the objectives. Rolled over wholesale after every move. */
export function writeOfficeFiles(folder: string, observation: Observation): void {
  const exits = observation.exits
    .map((exit) => `${exit.direction} (${exit.label}, ${exit.status === 'open' ? 'open' : 'locked'})`)
    .join(', ');
  const room = [
    `# ${observation.room.name}`,
    '',
    observation.room.description,
    '',
    observation.visible.length > 0
      ? `You can see: ${observation.visible.map((one) => one.name).join(', ')}.`
      : 'There is nothing here to see.',
    exits.length > 0 ? `Ways out: ${exits}.` : 'There is no way out.',
    '',
  ].join('\n');
  const pocket = [
    '# Pocket',
    '',
    observation.inventory.length > 0
      ? `You are carrying: ${observation.inventory.map((one) => one.name).join(', ')}.`
      : 'You are carrying nothing.',
    '',
  ].join('\n');
  const objectives = [
    '# Objectives',
    '',
    ...observation.goals.map(
      (goal) => `- ${goal.text}  [${goal.status === 'complete' ? 'done' : 'not done'}]`,
    ),
    '',
  ].join('\n');
  writeFileSync(join(folder, 'room.md'), room);
  writeFileSync(join(folder, 'pocket.md'), pocket);
  writeFileSync(join(folder, 'objectives.md'), objectives);
}

/** Open a shift: ask the server for a staff session and draw the office into the folder. */
export async function createStaffSession(options: {
  url: string;
  adventureId: string;
  folder: string;
  fetchImpl?: typeof fetch;
}): Promise<StaffView> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${trimUrl(options.url)}/api/staff`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adventureId: options.adventureId }),
  });
  const view = await readStaffBody(response);
  mkdirSync(options.folder, { recursive: true });
  writeOfficeFiles(options.folder, view.observation);
  const pointer: StaffSessionFile = {
    id: view.id,
    adventureId: view.adventureId,
    url: trimUrl(options.url),
  };
  writeFileSync(join(options.folder, SESSION_FILE), `${JSON.stringify(pointer, null, 2)}\n`);
  return view;
}

/** Make exactly one move in the folder's open shift and redraw the office. A path-like command is refused before anything is sent. */
export async function staffMove(options: {
  folder: string;
  command: string;
  url?: string;
  fetchImpl?: typeof fetch;
}): Promise<StaffView> {
  if (isPathLikeCommand(options.command)) {
    throw new Error('refused: a staff command cannot name a path outside the staff folder');
  }
  const pointer = JSON.parse(
    readFileSync(join(options.folder, SESSION_FILE), 'utf8'),
  ) as StaffSessionFile;
  const base = trimUrl(options.url ?? pointer.url);
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${base}/api/staff/${pointer.id}/command`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ raw: options.command }),
  });
  const view = await readStaffBody(response);
  writeOfficeFiles(options.folder, view.observation);
  return view;
}
