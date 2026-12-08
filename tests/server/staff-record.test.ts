/*
 * The shift record and its replay (warp#23492 slice 2, R9).
 *
 * Every command through the staff door is written down by the server beside
 * what it produced, and a recorded shift replays to exactly its record: the
 * same commands into a fresh shift land on the same observation, status and
 * move count. A tampered record does not replay clean — that is the check
 * doing its job.
 */

import { describe, expect, it } from 'vitest';
import { startSessionServer } from '../../src/server/server.js';
import { fetchShiftRecord, replayShiftRecord } from '../../src/cli/staff.js';
import type { ShiftRecord } from '../../src/cli/staff.js';

async function openStaff(url: string): Promise<string> {
  const response = await fetch(`${url}/api/staff`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adventureId: 'mission-impossible' }),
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

describe('the shift record', () => {
  it('writes down every command beside what it produced, refusals included', async () => {
    const started = await startSessionServer();
    try {
      const id = await openStaff(started.url);
      expect(await move(started.url, id, 'take keycard')).toBe(200);
      expect(await move(started.url, id, 'frobnicate')).toBe(200);
      expect(await move(started.url, id, 'open ../secret')).toBe(400);
      const record = await fetchShiftRecord(started.url, id);
      expect(record.adventureId).toBe('mission-impossible');
      expect(record.movesUsed).toBe(2);
      expect(record.entries.map((one) => [one.raw, one.result])).toEqual([
        ['take keycard', 'move'],
        ['frobnicate', 'move'],
        ['open ../secret', 'refused-path'],
      ]);
      expect(record.entries[0]?.parsed).toBe(true);
      expect(record.entries[1]?.parsed).toBe(false);
      expect(record.entries[0]?.message).toContain('keycard');
    } finally {
      await started.close();
    }
  });

  it('replays a recorded shift to exactly its record', async () => {
    const started = await startSessionServer();
    try {
      const id = await openStaff(started.url);
      for (const raw of ['take keycard', 'go corridor', 'open locker']) {
        expect(await move(started.url, id, raw)).toBe(200);
      }
      const record = await fetchShiftRecord(started.url, id);
      const replay = await replayShiftRecord(started.url, record);
      expect(replay.ok).toBe(true);
      expect(replay.mismatches).toEqual([]);
    } finally {
      await started.close();
    }
  });

  it('refuses to call a tampered record an exact match', async () => {
    const started = await startSessionServer();
    try {
      const id = await openStaff(started.url);
      expect(await move(started.url, id, 'take keycard')).toBe(200);
      const record = await fetchShiftRecord(started.url, id);
      const tampered: ShiftRecord = {
        ...record,
        entries: record.entries.map((one) => (one.raw === 'take keycard' ? { ...one, raw: 'wait' } : one)),
      };
      const replay = await replayShiftRecord(started.url, tampered);
      expect(replay.ok).toBe(false);
      expect(replay.mismatches.length).toBeGreaterThan(0);
    } finally {
      await started.close();
    }
  });
});
