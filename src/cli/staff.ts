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

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/**
 * The handbook every staff folder starts with (warp#23492, R5/R7). It says
 * what is true about the office, never about any particular world: the
 * command's own help (world-declared) reaches the staff member through the
 * server, not through this file.
 */
const HANDBOOK_TEXT = `# Staff handbook

You are a staff member, and this folder is your office. Your moves go through the one staff command: each call is exactly one move, and the server holds the world. Nothing else you can reach changes it.

Read the office files whenever you like — \`room.md\` for where you stand and what you can see, \`pocket.md\` for what you are carrying, \`objectives.md\` for what you are for. Reading costs nothing. Only a move costs a move, and a shift allows 20.

\`notebook.md\` in this folder is yours. It is handed back to you at the start of every shift, and nobody edits it but you. Use it to keep what will matter next time:

- Write what is true about the office, not what was just done.
- Record your thoughts as they go, your progress, and failures as soon as you find them.
- End with suggestions for the next shift — it's important for the next adventure.

Nobody will give you an answer key, leads, or corrections to your notes. What you write is what the next shift knows.
`;

/** A fresh notebook: a heading and nothing else, so anything beyond it is the staff member's own writing. */
const NOTEBOOK_SEED = '# Notebook\n\n';

/** Whether the staff member has written anything in their notebook beyond its seed. */
export function notebookHasNotes(folder: string): boolean {
  const path = join(folder, 'notebook.md');
  if (!existsSync(path)) return false;
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .some((line) => line.length > 0 && line !== '# Notebook');
}

/** Lay down the parts of the folder that carry across shifts: the handbook (rewritten the same) and the notebook (theirs, unless blanked). */
function ensureStaffFolder(folder: string, blankNotebook: boolean): void {
  writeFileSync(join(folder, 'handbook.md'), HANDBOOK_TEXT);
  const notebook = join(folder, 'notebook.md');
  if (blankNotebook || !existsSync(notebook)) {
    writeFileSync(notebook, NOTEBOOK_SEED);
  }
}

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

/** Open a shift: ask the server for a staff session and draw the office into the folder. The folder's handbook and notebook are laid down first; the notebook survives unless blanked. */
export async function createStaffSession(options: {
  url: string;
  adventureId: string;
  folder: string;
  blankNotebook?: boolean;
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
  ensureStaffFolder(options.folder, options.blankNotebook ?? false);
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

/** One line of a shift record: a command sent through the door beside what it produced. */
export interface ShiftRecordEntry {
  index: number;
  raw: string;
  result: 'move' | 'refused-path' | 'interview';
  parsed?: boolean;
  message?: string | null;
}

/** A recorded shift, as the server keeps it: enough to replay the whole shift and check the landing. */
export interface ShiftRecord {
  id: string;
  adventureId: string;
  version: string;
  status: string;
  movesUsed: number;
  movesLeft: number;
  entries: ShiftRecordEntry[];
  observation: Observation;
}

/** Fetch a shift's record from the server. */
export async function fetchShiftRecord(
  url: string,
  sessionId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ShiftRecord> {
  const response = await fetchImpl(`${trimUrl(url)}/api/staff/${sessionId}/record`);
  const body = (await response.json()) as ShiftRecord & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? `the staff server answered ${response.status}`);
  }
  return body;
}

/**
 * Replay a recorded shift into a fresh one and compare the landing: final
 * observation, status and move count. Anything that moved is named.
 */
export async function replayShiftRecord(
  url: string,
  record: ShiftRecord,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; mismatches: string[] }> {
  const base = trimUrl(url);
  const created = await fetchImpl(`${base}/api/staff`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adventureId: record.adventureId }),
  });
  let view = await readStaffBody(created);
  for (const entry of record.entries) {
    if (entry.result !== 'move') continue;
    const response = await fetchImpl(`${base}/api/staff/${view.id}/command`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ raw: entry.raw }),
    });
    view = await readStaffBody(response);
  }
  const mismatches: string[] = [];
  if (view.status !== record.status) {
    mismatches.push(`status: replay landed on ${view.status}, record says ${record.status}`);
  }
  if (view.movesUsed !== record.movesUsed) {
    mismatches.push(`moves: replay used ${view.movesUsed}, record says ${record.movesUsed}`);
  }
  // The landing is the world as it stands, not the last turn's prose: a
  // move response carries that turn's messages, a fetched record does not.
  const landed = { ...view.observation, messages: [] };
  const recorded = { ...record.observation, messages: [] };
  if (JSON.stringify(landed) !== JSON.stringify(recorded)) {
    mismatches.push('observation: replay landing differs from the record');
  }
  return { ok: mismatches.length === 0, mismatches };
}

/** One staff member's roster outcome. */
export interface RosterStaffResult {
  name: string;
  folder: string;
  shifts: Array<{ status: string; movesUsed: number; replayOk: boolean }>;
  keptNotes: boolean;
}

/**
 * Run a roster as one command (warp#23492, R10): several staff over several
 * shifts. Each shift is a fresh server session — the office resets — in the
 * staff member's persistent folder, so the notebook carries over. Every
 * shift is recorded and replayed before the next begins. The result, also
 * written to `roster-result.json` in the root folder, says who kept notes.
 */
export async function runRoster(options: {
  url: string;
  rootFolder: string;
  staff: Array<{ name: string; adventureId: string }>;
  shifts: number;
  commandsFor: (adventureId: string) => string[];
  blankNotebook?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<RosterStaffResult[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  mkdirSync(options.rootFolder, { recursive: true });
  const results: RosterStaffResult[] = [];
  for (const member of options.staff) {
    if (member.name.includes('/') || member.name.includes('..')) {
      throw new Error(`refused: staff name ${member.name} cannot name a path`);
    }
    const folder = join(options.rootFolder, member.name);
    const shifts: RosterStaffResult['shifts'] = [];
    for (let shift = 0; shift < options.shifts; shift += 1) {
      let view = await createStaffSession({
        url: options.url,
        adventureId: member.adventureId,
        folder,
        blankNotebook: options.blankNotebook ?? false,
        fetchImpl,
      });
      for (const command of options.commandsFor(member.adventureId)) {
        view = await staffMove({ folder, command, fetchImpl });
        if (view.status !== 'running') break;
      }
      const record = await fetchShiftRecord(options.url, view.id, fetchImpl);
      const replay = await replayShiftRecord(options.url, record, fetchImpl);
      shifts.push({ status: view.status, movesUsed: view.movesUsed, replayOk: replay.ok });
    }
    results.push({ name: member.name, folder, shifts, keptNotes: notebookHasNotes(folder) });
  }
  writeFileSync(
    join(options.rootFolder, 'roster-result.json'),
    `${JSON.stringify({ staff: results }, null, 2)}\n`,
  );
  return results;
}

/** The four fixed headings of the exit interview, identical for every world and every roster (warp#23492, R8). */
export const INTERVIEW_HEADINGS = [
  'What happened in your shift',
  'What the world let you know, and when',
  'Where the engine helped or hindered you',
  'What you would change',
] as const;

/**
 * The exit interview prompt: asked once, with no tools, under the same four
 * headings whatever world the shift was played in, so answers can be read
 * across a whole roster. It carries the shift's summary line and nothing
 * about any world.
 */
export function buildInterviewPrompt(summary: {
  status: string;
  movesUsed: number;
  movesLeft: number;
}): string {
  return [
    'Your shift is over. This is the exit interview: answer once, in plain text, under the four headings below, in this order. You have no tools in this conversation — do not call any, and do not ask for any. Write for whoever reads these answers across the roster.',
    '',
    `Shift summary: status ${summary.status}, ${summary.movesUsed} moves used, ${summary.movesLeft} moves left.`,
    '',
    ...INTERVIEW_HEADINGS.flatMap((heading) => [`## ${heading}`, '']),
  ].join('\n');
}

function readPointer(folder: string): StaffSessionFile {
  return JSON.parse(readFileSync(join(folder, SESSION_FILE), 'utf8')) as StaffSessionFile;
}

/** The folder shift's public summary, for whoever is about to ask the exit interview. */
export async function fetchStaffSummary(options: {
  folder: string;
  url?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ status: string; movesUsed: number; movesLeft: number }> {
  const pointer = readPointer(options.folder);
  const base = trimUrl(options.url ?? pointer.url);
  const fetchImpl = options.fetchImpl ?? fetch;
  const view = await readStaffBody(
    await fetchImpl(`${base}/api/staff/${pointer.id}`),
  );
  return { status: view.status, movesUsed: view.movesUsed, movesLeft: view.movesLeft };
}

/** Record the staff member's interview answer beside their shift. The server refuses a second. */
export async function submitInterview(options: {
  folder: string;
  text: string;
  url?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ recorded: true }> {
  const pointer = readPointer(options.folder);
  const base = trimUrl(options.url ?? pointer.url);
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${base}/api/staff/${pointer.id}/interview`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: options.text }),
  });
  const body = (await response.json()) as { recorded?: boolean; error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? `the staff server answered ${response.status}`);
  }
  return { recorded: true };
}
