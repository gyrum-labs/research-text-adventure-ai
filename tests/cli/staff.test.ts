/*
 * The staff command and the office files (warp#23492 slice 1).
 *
 * One invocation is one move. The staff folder holds only what the staff
 * member may see — the office drawn as read-only files, redrawn after every
 * move — plus the session pointer. No adventure content, and nothing that
 * names a solution, ever reaches the folder.
 */

import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { startSessionServer } from '../../src/server/server.js';
import { createStaffSession, isPathLikeCommand, staffMove } from '../../src/cli/staff.js';
import { STAFF_MAX_MOVES } from '../../src/runner/limits.js';

function folderText(folder: string): string {
  return readdirSync(folder)
    .map((name) => readFileSync(join(folder, name), 'utf8'))
    .join('\n');
}

describe('the staff command', () => {
  it('opens a folder holding the office and nothing else', async () => {
    const started = await startSessionServer();
    const folder = mkdtempSync(join(tmpdir(), 'staff-folder-'));
    try {
      const view = await createStaffSession({ url: started.url, adventureId: 'mission-impossible', folder });
      expect(view.observation.room.name).toBe('Briefing Room');
      expect(readFileSync(join(folder, 'room.md'), 'utf8')).toContain('Briefing Room');
      expect(readFileSync(join(folder, 'pocket.md'), 'utf8').toLowerCase()).toContain('carrying nothing');
      expect(readFileSync(join(folder, 'objectives.md'), 'utf8')).toContain('Disarm the bomb');
      const all = folderText(folder);
      expect(all).not.toContain('4821');
      expect(all).not.toContain('YELLOW');
      expect(all.toLowerCase()).not.toContain('gold path');
      expect(JSON.parse(readFileSync(join(folder, '.staff-session.json'), 'utf8')).id).toBe(view.id);
    } finally {
      await started.close();
    }
  });

  it('makes one move per invocation and redraws the office to match', async () => {
    const started = await startSessionServer();
    const folder = mkdtempSync(join(tmpdir(), 'staff-folder-'));
    try {
      await createStaffSession({ url: started.url, adventureId: 'mission-impossible', folder });
      const after = await staffMove({ folder, command: 'take keycard' });
      expect(after.movesUsed).toBe(1);
      expect(after.movesLeft).toBe(STAFF_MAX_MOVES - 1);
      expect(readFileSync(join(folder, 'pocket.md'), 'utf8')).toContain('keycard');
      expect(readFileSync(join(folder, 'room.md'), 'utf8')).not.toContain('keycard');
      // Reading the office is local and free: the count has not moved.
      folderText(folder);
      const check = await fetch(`${started.url}/api/staff/${after.id}`);
      expect(((await check.json()) as { movesUsed: number }).movesUsed).toBe(1);
    } finally {
      await started.close();
    }
  });

  it('refuses path-like commands locally, without touching the server', async () => {
    expect(isPathLikeCommand('take keycard')).toBe(false);
    expect(isPathLikeCommand('unlock vault door with keycard')).toBe(false);
    expect(isPathLikeCommand('open ../secret')).toBe(true);
    expect(isPathLikeCommand('read /etc/passwd')).toBe(true);
    const folder = mkdtempSync(join(tmpdir(), 'staff-folder-'));
    let calls = 0;
    const countingFetch = (async () => {
      calls += 1;
      throw new Error('must not be called');
    }) as typeof fetch;
    await expect(staffMove({ folder, command: 'open ../secret', fetchImpl: countingFetch }))
      .rejects.toThrow(/refused/);
    expect(calls).toBe(0);
  });

  it('makes no move when the server is unreachable: nothing is carried locally', async () => {
    const started = await startSessionServer();
    const folder = mkdtempSync(join(tmpdir(), 'staff-folder-'));
    await createStaffSession({ url: started.url, adventureId: 'mission-impossible', folder });
    const before = folderText(folder);
    await started.close();
    await expect(staffMove({ folder, command: 'take keycard' })).rejects.toThrow();
    expect(folderText(folder)).toBe(before);
  });
});
