import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startBatch, writePlan, type BatchOptions } from '../../src/cli/batch.js';
import { loadLedger } from '../../src/runner/batch.js';
import { goldPathFor } from '../../src/adventures/index.js';

const plannedModel = 'offline/planned-model';
const prices = {
  source: 'offline fixture', checkedAt: '2026-12-09T00:00:00Z',
  inputPerMillion: 0.05, outputPerMillion: 0.25,
};

function options(): BatchOptions {
  return {
    root: mkdtempSync(join(tmpdir(), 'batch-cli-start-')), world: 'hotfix-2-4-1',
    runs: 1, model: plannedModel, maxTotalUsd: 0.05, maxPerRunUsd: 0.025,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('starting a saved batch', () => {
  it.each([undefined, plannedModel])('sends the saved model with option %s (warp#24965)', async (model) => {
    const planned = options();
    await writePlan(planned, prices);
    const requests: string[] = [];
    const route = goldPathFor(planned.world!);
    vi.stubEnv('OPENROUTER_API_KEY', 'offline-fixture');
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const request = JSON.parse(String(init.body)) as { model: string };
      const command = route[requests.length];
      requests.push(request.model);
      return Response.json({
        choices: [{ message: { content: `COMMAND: ${command}` }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 100, completion_tokens: 10 },
      });
    });

    await startBatch({ root: planned.root, model });

    expect(requests).toEqual(route.map(() => plannedModel));
    const ledger = loadLedger(planned.root);
    expect(ledger.cells[0]).toMatchObject({ outcome: 'success', chargeState: 'settled' });
    expect(ledger.spentUsd).toBeCloseTo(route.length * (100 * 0.05 + 10 * 0.25) / 1_000_000, 9);
    expect(ledger.reservedUsd).toBe(0);
  });

  it('refuses an explicit model mismatch before touching the provider or ledger (warp#24965)', async () => {
    const planned = options();
    await writePlan(planned, prices);
    const ledgerPath = join(planned.root, 'ledger.json');
    const before = readFileSync(ledgerPath);
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 503 }));
    vi.stubEnv('OPENROUTER_API_KEY', 'offline-fixture');
    vi.stubGlobal('fetch', fetch);

    await expect(startBatch({ ...planned, model: 'offline/other-model' })).rejects.toThrow(plannedModel);

    expect(fetch).not.toHaveBeenCalled();
    expect(readFileSync(ledgerPath)).toEqual(before);
  });
});
