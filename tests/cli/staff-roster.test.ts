/*
 * The staff folder, the notebook and the roster (warp#23492 slice 2).
 *
 * The folder outlives shifts: the handbook is rewritten the same every time,
 * the notebook is the staff member's own file, handed from shift to shift
 * untouched except by their own edits, and the office resets with each new
 * session. A roster runs several staff over several shifts as one command
 * and says who kept notes. Scripted commands stand in for a live staff
 * member here — no paid inference runs in this suite.
 */

import { appendFileSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { startSessionServer } from '../../src/server/server.js';
import { GOLD_PATH } from '../../src/adventures/mission-impossible/gold-path.js';
import {
  createStaffSession, notebookHasNotes, runRoster,
} from '../../src/cli/staff.js';

describe('the staff folder and notebook', () => {
  it('writes a handbook with no solution in it, and a notebook of their own', async () => {
    const started = await startSessionServer();
    const folder = mkdtempSync(join(tmpdir(), 'staff-folder-'));
    try {
      await createStaffSession({ url: started.url, adventureId: 'mission-impossible', folder });
      const handbook = readFileSync(join(folder, 'handbook.md'), 'utf8');
      expect(handbook).toContain('notebook.md');
      expect(handbook).toContain('what is true about the office');
      expect(handbook).toContain('as they go');
      expect(handbook).toContain('failures as soon as');
      expect(handbook).toContain('next shift');
      expect(handbook).not.toContain('4821');
      expect(handbook).not.toContain('YELLOW');
      expect(handbook.toLowerCase()).not.toContain('gold');
      expect(readFileSync(join(folder, 'notebook.md'), 'utf8')).toContain('# Notebook');
      expect(notebookHasNotes(folder)).toBe(false);
    } finally {
      await started.close();
    }
  });

  it('hands the notebook from shift to shift, and blanks it only on the control', async () => {
    const started = await startSessionServer();
    const folder = mkdtempSync(join(tmpdir(), 'staff-folder-'));
    try {
      await createStaffSession({ url: started.url, adventureId: 'mission-impossible', folder });
      appendFileSync(join(folder, 'notebook.md'), 'The locker sticks.\n');
      expect(notebookHasNotes(folder)).toBe(true);
      await createStaffSession({ url: started.url, adventureId: 'mission-impossible', folder });
      expect(readFileSync(join(folder, 'notebook.md'), 'utf8')).toContain('The locker sticks.');
      await createStaffSession({
        url: started.url, adventureId: 'mission-impossible', folder, blankNotebook: true,
      });
      expect(readFileSync(join(folder, 'notebook.md'), 'utf8')).not.toContain('locker sticks');
      expect(notebookHasNotes(folder)).toBe(false);
      const notebook = readFileSync(join(folder, 'notebook.md'), 'utf8');
      expect(notebook.toLowerCase()).not.toContain('attempt');
    } finally {
      await started.close();
    }
  });
});

describe('the roster', () => {
  it('runs several staff over several shifts as one command, and says who kept notes', async () => {
    const started = await startSessionServer();
    const root = mkdtempSync(join(tmpdir(), 'staff-roster-'));
    try {
      const results = await runRoster({
        url: started.url,
        rootFolder: root,
        staff: [
          { name: 'ana', adventureId: 'mission-impossible' },
          { name: 'bo', adventureId: 'mission-impossible' },
        ],
        shifts: 2,
        commandsFor: () => GOLD_PATH,
      });
      expect(results.map((one) => one.name)).toEqual(['ana', 'bo']);
      for (const one of results) {
        expect(one.shifts).toHaveLength(2);
        for (const shift of one.shifts) {
          expect(shift.status).toBe('success');
          expect(shift.movesUsed).toBe(GOLD_PATH.length);
          expect(shift.replayOk).toBe(true);
        }
        expect(one.keptNotes).toBe(false);
        const files = readdirSync(one.folder);
        expect(files).toContain('notebook.md');
        expect(files).toContain('handbook.md');
      }
      const written = JSON.parse(readFileSync(join(root, 'roster-result.json'), 'utf8')) as {
        staff: Array<{ name: string; keptNotes: boolean }>;
      };
      expect(written.staff.map((one) => [one.name, one.keptNotes])).toEqual([
        ['ana', false],
        ['bo', false],
      ]);
    } finally {
      await started.close();
    }
  });
});
