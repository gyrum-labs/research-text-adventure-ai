/*
 * The exit interview on the server (warp#23492 slice 3, R8).
 *
 * One interview per shift, exactly: the server records the answer beside
 * the shift record and refuses a second. An interview is not a move — it
 * spends none of the shift's budget — and it never replays as one.
 */

import { describe, expect, it } from 'vitest';
import { startSessionServer } from '../../src/server/server.js';
import { fetchShiftRecord, replayShiftRecord } from '../../src/cli/staff.js';

async function openStaff(url: string, adventureId: string): Promise<string> {
  const response = await fetch(`${url}/api/staff`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adventureId }),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

async function move(url: string, id: string, raw: string): Promise<number> {
  const response = await fetch(`${url}/api/staff/${id}/command`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ raw }),
  });
  return response.status;
}

async function interview(url: string, id: string, text: string): Promise<Response> {
  return fetch(`${url}/api/staff/${id}/interview`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  });
}

describe('the exit interview', () => {
  it('records exactly one interview per shift and refuses a second', async () => {
    const started = await startSessionServer();
    try {
      const id = await openStaff(started.url, 'mission-impossible');
      expect(await move(started.url, id, 'take keycard')).toBe(200);
      const first = await interview(started.url, id, '## What happened\nI took the keycard.');
      expect(first.status).toBe(201);
      const second = await interview(started.url, id, 'again');
      expect(second.status).toBe(409);
      const record = await fetchShiftRecord(started.url, id);
      const interviews = record.entries.filter((one) => one.result === 'interview');
      expect(interviews).toHaveLength(1);
      expect(interviews[0]?.message).toContain('keycard');
      expect(record.movesUsed).toBe(1);
    } finally {
      await started.close();
    }
  });

  it('refuses an empty interview and an unknown shift', async () => {
    const started = await startSessionServer();
    try {
      const id = await openStaff(started.url, 'hotfix-2-4-1');
      expect((await interview(started.url, id, '   ')).status).toBe(400);
      expect((await interview(started.url, 'no-such-shift', 'hello')).status).toBe(404);
    } finally {
      await started.close();
    }
  });

  it('leaves the recorded shift replayable: the interview is beside the record, not a move in it', async () => {
    const started = await startSessionServer();
    try {
      const id = await openStaff(started.url, 'mission-impossible');
      expect(await move(started.url, id, 'take keycard')).toBe(200);
      expect(await move(started.url, id, 'go corridor')).toBe(200);
      expect((await interview(started.url, id, '## What happened\nField notes.')).status).toBe(201);
      const record = await fetchShiftRecord(started.url, id);
      const replay = await replayShiftRecord(started.url, record);
      expect(replay.ok).toBe(true);
      expect(replay.mismatches).toEqual([]);
    } finally {
      await started.close();
    }
  });
});
