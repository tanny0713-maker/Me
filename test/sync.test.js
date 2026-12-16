import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasData, reconcile, createSaver, connectCloud } from '../src/sync.js';
import { emptyState } from '../src/store.js';

test('hasData', () => {
  assert.equal(hasData(emptyState()), false);
  assert.equal(hasData({ ...emptyState(), scans: [{}] }), true);
  assert.equal(hasData(null), false);
});

test('reconcile prefers the cloud copy and uploads local-only data', () => {
  const local = { ...emptyState(), days: { '2026-12-16': {} } };
  const remote = { ...emptyState(), scans: [{ date: '2026-05-11' }] };
  assert.deepEqual(reconcile(local, remote), { state: remote, upload: false });
  assert.deepEqual(reconcile(local, null), { state: local, upload: true });
  assert.deepEqual(reconcile(emptyState(), null), { state: emptyState(), upload: false });
});

test('createSaver writes one at a time and skips to the newest state', async () => {
  const written = [];
  let release;
  const write = (s) => {
    written.push(s);
    return new Promise((r) => (release = r));
  };
  const saver = createSaver(write);
  const first = saver.save(1);
  saver.save(2);
  saver.save(3);
  assert.deepEqual(written, [1]);
  release();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(written, [1, 3]);
  release();
  await first;
});

test('createSaver reports errors and keeps going', async () => {
  const statuses = [];
  const saver = createSaver(async () => {
    throw new Error('nope');
  }, (s) => statuses.push(s));
  await saver.save(1);
  assert.deepEqual(statuses, ['saving', 'error']);
});

test('connectCloud is null outside an artifact', async () => {
  assert.equal(await connectCloud(), null);
});

test('connectCloud loads and saves through a db document', async () => {
  const store = {};
  globalThis.claude = {
    use: async (name) =>
      name === 'db'
        ? {
            doc: (path) => ({
              get: async () => ({ exists: path in store, data: () => store[path], metadata: {} }),
              set: async (v) => {
                store[path] = v;
              },
            }),
          }
        : { id: async () => 'u1' },
  };
  try {
    const cloud = await connectCloud();
    assert.equal(await cloud.load(), null);
    await cloud.save({ a: 1 });
    assert.ok('data/users/u1/me-log' in store);
    assert.deepEqual(await cloud.load(), { a: 1 });
  } finally {
    delete globalThis.claude;
  }
});
