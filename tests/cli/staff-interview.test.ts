/*
 * The interview prompt and submission (warp#23492 slice 3, R8).
 *
 * The prompt is fixed and world-free: the same four headings for every
 * world, one question asked once with no tools available, so answers can be
 * read across a whole roster. Submitting an answer records it on the server
 * beside the shift; the prompt itself carries nothing about any world
 * beyond the shift's own summary line.
 */

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { startSessionServer } from '../../src/server/server.js';
import {
  buildInterviewPrompt, createStaffSession, INTERVIEW_HEADINGS, submitInterview,
} from '../../src/cli/staff.js';

describe('the interview prompt', () => {
  it('asks under the four fixed headings, in order, with no tools', () => {
    const prompt = buildInterviewPrompt({ status: 'success', movesUsed: 10, movesLeft: 10 });
    let at = -1;
    for (const heading of INTERVIEW_HEADINGS) {
      const found = prompt.indexOf(heading);
      expect(found, heading).toBeGreaterThan(at);
      at = found;
    }
    expect(prompt).toContain('no tools');
    expect(prompt).toContain('success');
    expect(prompt).not.toContain('4821');
    expect(prompt).not.toContain('YELLOW');
    expect(prompt.toLowerCase()).not.toContain('gold');
  });

  it('is the same prompt whatever world the shift was played in', () => {
    const one = buildInterviewPrompt({ status: 'running', movesUsed: 3, movesLeft: 17 });
    const two = buildInterviewPrompt({ status: 'running', movesUsed: 3, movesLeft: 17 });
    expect(one).toBe(two);
    for (const heading of INTERVIEW_HEADINGS) {
      expect(one).toContain(heading);
    }
  });
});

describe('submitting the interview', () => {
  it('records the answer on the server beside the shift', async () => {
    const started = await startSessionServer();
    const folder = mkdtempSync(join(tmpdir(), 'staff-folder-'));
    try {
      const view = await createStaffSession({ url: started.url, adventureId: 'mission-impossible', folder });
      const recorded = await submitInterview({
        folder, text: '## What happened in your shift\nI finished.', url: started.url,
      });
      expect(recorded.recorded).toBe(true);
      const record = await fetch(`${started.url}/api/staff/${view.id}/record`);
      const body = (await record.json()) as { entries: Array<{ result: string; message?: string | null }> };
      expect(body.entries.filter((one) => one.result === 'interview')).toHaveLength(1);
    } finally {
      await started.close();
    }
  });
});
