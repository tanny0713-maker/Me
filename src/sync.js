// Optional sync for when the page runs as a Claude artifact. There, the
// page's private `db` keeps the log in the viewer's Claude account, so it
// survives across devices and browsers. Anywhere else (GitHub Pages, a local
// server) none of this is available and the app uses localStorage only.

/** True when a state holds anything the person entered. */
export function hasData(state) {
  return Boolean(
    state &&
      (Object.keys(state.days ?? {}).length ||
        (state.scans ?? []).length ||
        Object.keys(state.sessions ?? {}).length),
  );
}

/**
 * Decide what to show after the cloud answers.
 * - cloud has a saved log -> use it (it is the copy every device shares)
 * - cloud is empty but this browser has entries -> keep local and upload it
 * - both empty -> keep local, nothing to upload
 */
export function reconcile(local, remote) {
  if (remote) return { state: remote, upload: false };
  return { state: local, upload: hasData(local) };
}

/**
 * Serialises saves: at most one write in flight, and only the newest pending
 * state is written after it. `write` returns a promise.
 */
export function createSaver(write, onStatus = () => {}) {
  let pending = null;
  let running = false;
  async function run() {
    running = true;
    while (pending) {
      const next = pending;
      pending = null;
      try {
        onStatus('saving');
        await write(next);
        onStatus(pending ? 'saving' : 'saved');
      } catch (err) {
        onStatus('error', err);
      }
    }
    running = false;
  }
  return {
    save(state) {
      pending = state;
      if (!running) return run();
      return Promise.resolve();
    },
  };
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

/**
 * Connect to the artifact's private db. Resolves null when not running as an
 * artifact, when signed out, or when anything fails.
 */
export async function connectCloud(timeoutMs = 10000) {
  try {
    const use = globalThis.claude?.use;
    if (typeof use !== 'function') return null;
    const [db, user] = await withTimeout(Promise.all([use('db'), use('user')]), timeoutMs);
    if (!db || !user) return null;
    const id = await user.id();
    if (!id) return null;
    const ref = db.doc(`data/users/${id}/me-log`);
    return {
      async load() {
        const snap = await withTimeout(ref.get(), timeoutMs);
        if (snap.metadata?.fromCache && !snap.exists) throw new Error('offline');
        return snap.exists ? JSON.parse(snap.data().json) : null;
      },
      async save(state) {
        await ref.set({ json: JSON.stringify(state), savedAt: Date.now() });
      },
    };
  } catch {
    return null;
  }
}

/** Save a backup file through the artifact's downloads capability, if any. */
export async function artifactDownloads() {
  try {
    const use = globalThis.claude?.use;
    return typeof use === 'function' ? await use('downloads') : null;
  } catch {
    return null;
  }
}
