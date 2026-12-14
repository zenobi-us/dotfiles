import { saveCheck, readCheck, selectionPath } from 'selection-source';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { watch } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
const root = await mkdtemp(join(tmpdir(), 'check-publication-'));
process.env.XDG_STATE_HOME = root;
const runId = '11111111-1111-4111-8111-111111111111';
const path = selectionPath(runId, 'startup');
await mkdir(dirname(path), { recursive: true });
let failures = 0;
try {
  for (let attempt = 0; attempt < 500; attempt++) {
    const signal = Promise.withResolvers<void>();
    const watcher = watch(dirname(path), () => signal.resolve());
    const check = {
      schemaVersion: 'muxer-model-check/v1', runId, stage: 'startup', status: 'accepted',
      state: {
        schemaVersion: 'agent-model-state/v1', agent: 'omp', version: '19.4.9',
        session: 'worker', instance: 'activation', observed: { provider: 'openai', model: 'gpt-4.1' },
        revision: 1, capturedAt: Date.now(), channel: 'live-extension',
      },
    } as const;
    const writer = saveCheck(check);
    try {
      // Match waitCheck: check once, wait for any directory event, then read again.
      if (!await readCheck(runId, 'startup')) {
        await signal.promise;
        await readCheck(runId, 'startup');
      }
    } catch (error) {
      failures++;
      console.log(JSON.stringify({ attempt, failure: String(error) }));
    } finally {
      await writer;
      watcher.close();
      await rm(path);
    }
  }
  console.log(JSON.stringify({ trials: 500, failures, producer: 'unmodified saveCheck', consumer: 'unmodified readCheck after fs.watch' }));
} finally { await rm(root, { recursive: true, force: true }); }
