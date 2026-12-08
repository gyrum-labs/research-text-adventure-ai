/*
 * The staff door (warp#23492 slice 1).
 *
 * A staff session is the second way to play the engine: the server holds the
 * true state, the staff member sends one command per call through one door,
 * and only the public observation ever comes back. These tests hold the door
 * to its word: no snapshot, no reset, no demos, no hidden state, and a move
 * budget the staff member cannot extend from their side.
 */

import { describe, expect, it } from 'vitest';
import { startSessionServer } from '../../src/server/server.js';
import { adventure } from '../../src/adventures/mission-impossible/adventure.js';
import { commandHelp } from '../../src/kernel/parser.js';
import { STAFF_MAX_MOVES } from '../../src/runner/limits.js';

interface StaffView {
  id: string;
  adventureId: string;
  brief?: string;
  help?: string;
  message?: string | null;
  parsed?: boolean;
  messages?: string[];
  observation: {
    room: { name: string };
    inventory: Array<{ name: string }>;
    messages: string[];
  };
  status: string;
  movesUsed: number;
  movesLeft: number;
}

async function openStaff(url: string): Promise<StaffView> {
  const response = await fetch(`${url}/api/staff`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adventureId: adventure.id }),
  });
  expect(response.status).toBe(201);
  return (await response.json()) as StaffView;
}

async function sendMove(url: string, id: string, raw: string): Promise<Response> {
  return fetch(`${url}/api/staff/${id}/command`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ raw }),
  });
}

function keysDeep(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    value.forEach((one) => keysDeep(one, found));
  } else if (value !== null && typeof value === 'object') {
    for (const [key, one] of Object.entries(value)) {
      found.add(key);
      keysDeep(one, found);
    }
  }
  return found;
}

describe('the staff door', () => {
  it('opens a shift with the brief, the world help and the public view only', async () => {
    const started = await startSessionServer();
    try {
      const view = await openStaff(started.url);
      expect(view.adventureId).toBe(adventure.id);
      expect(view.brief).toBe(adventure.brief);
      expect(view.help).toBe(commandHelp(adventure));
      expect(view.observation.room.name).toBe('Briefing Room');
      expect(view.movesUsed).toBe(0);
      expect(view.movesLeft).toBe(STAFF_MAX_MOVES);
      const keys = keysDeep(view);
      for (const forbidden of ['state', 'hash', 'events', 'flags']) {
        expect(keys.has(forbidden), forbidden).toBe(false);
      }
      expect(JSON.stringify(view)).not.toContain('4821');
      expect(JSON.stringify(view)).not.toContain('YELLOW');
    } finally {
      await started.close();
    }
  });

  it('applies exactly one move per call and counts every attempt', async () => {
    const started = await startSessionServer();
    try {
      const view = await openStaff(started.url);
      const first = await sendMove(started.url, view.id, 'take keycard');
      expect(first.status).toBe(200);
      const afterTake = (await first.json()) as StaffView;
      expect(afterTake.movesUsed).toBe(1);
      expect(afterTake.movesLeft).toBe(STAFF_MAX_MOVES - 1);
      expect(afterTake.observation.inventory.map((one) => one.name)).toContain('keycard');
      expect(afterTake.message ?? afterTake.messages?.join('\n') ?? '').toContain('keycard');

      const garbled = await sendMove(started.url, view.id, 'frobnicate the knob');
      expect(garbled.status).toBe(200);
      const afterGarbled = (await garbled.json()) as StaffView;
      expect(afterGarbled.parsed).toBe(false);
      expect(afterGarbled.movesUsed).toBe(2);
    } finally {
      await started.close();
    }
  });

  it('ends the shift exactly at the move limit, enforced server-side', async () => {
    const started = await startSessionServer();
    try {
      const view = await openStaff(started.url);
      let last: StaffView | undefined;
      for (let i = 0; i < STAFF_MAX_MOVES; i += 1) {
        const response = await sendMove(started.url, view.id, 'wait');
        expect(response.status).toBe(200);
        last = (await response.json()) as StaffView;
      }
      expect(last?.movesLeft).toBe(0);
      const over = await sendMove(started.url, view.id, 'wait');
      expect(over.status).toBe(409);
      const body = (await over.json()) as { error: string };
      expect(body.error).toContain('move limit');
    } finally {
      await started.close();
    }
  });

  it('has one door: no snapshot, reset, demo or page session for a staff id', async () => {
    const started = await startSessionServer();
    try {
      const view = await openStaff(started.url);
      const pageSession = await fetch(`${started.url}/api/session/${view.id}`);
      expect(pageSession.status).toBe(404);
      const reset = await fetch(`${started.url}/api/staff/${view.id}/reset`, { method: 'POST' });
      expect(reset.status).toBe(404);
      const snapshot = await fetch(`${started.url}/api/staff/${view.id}/snapshot`);
      expect(snapshot.status).toBe(404);
      const demo = await fetch(`${started.url}/api/runs`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ adventureId: view.id, policy: 'scripted' }),
      });
      expect(demo.status).toBe(404);
      const unknown = await fetch(`${started.url}/api/staff/does-not-exist`);
      expect(unknown.status).toBe(404);
      const unknownWorld = await fetch(`${started.url}/api/staff`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ adventureId: 'nope' }),
      });
      expect(unknownWorld.status).toBe(404);
    } finally {
      await started.close();
    }
  });

  it('refuses a command naming a path, without spending a move', async () => {
    const started = await startSessionServer();
    try {
      const view = await openStaff(started.url);
      const refused = await sendMove(started.url, view.id, 'open ../secret');
      expect(refused.status).toBe(400);
      const after = await fetch(`${started.url}/api/staff/${view.id}`);
      expect(after.status).toBe(200);
      const body = (await after.json()) as StaffView;
      expect(body.movesUsed).toBe(0);
      expect(body.movesLeft).toBe(STAFF_MAX_MOVES);
    } finally {
      await started.close();
    }
  });
});
