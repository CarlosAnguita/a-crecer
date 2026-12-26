export const SYNC_DEBOUNCE_MS = 1800;

export function createSyncQueue({
  debounceMs = SYNC_DEBOUNCE_MS,
  syncBatch,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
} = {}) {
  if (typeof syncBatch !== 'function') {
    throw new Error('createSyncQueue necesita syncBatch');
  }

  let timer = null;
  const pending = new Map();
  let inFlight = false;
  let rerunAfterFlight = false;
  let immediateAfterFlight = false;
  let lastError = null;
  const idleWaiters = [];

  function clearDebounce() {
    if (timer != null) {
      clearTimeoutFn(timer);
      timer = null;
    }
  }

  function isIdle() {
    return !inFlight && timer == null && pending.size === 0;
  }

  function notifyIdle() {
    if (!isIdle()) return;
    const waiters = idleWaiters.splice(0, idleWaiters.length);
    waiters.forEach((resolve) => resolve());
  }

  function waitForIdle() {
    if (isIdle()) return Promise.resolve();
    return new Promise((resolve) => idleWaiters.push(resolve));
  }

  function armDebounce() {
    clearDebounce();
    timer = setTimeoutFn(() => {
      timer = null;
      run({ immediate: false }).catch(() => {});
    }, debounceMs);
  }

  async function run({ immediate = false } = {}) {
    clearDebounce();

    if (inFlight) {
      rerunAfterFlight = true;
      if (immediate) immediateAfterFlight = true;
      return waitForIdle();
    }

    if (pending.size === 0) {
      notifyIdle();
      return;
    }

    inFlight = true;
    lastError = null;
    const batch = [...pending.entries()];
    pending.clear();

    try {
      await syncBatch(batch.map(([, value]) => value));
    } catch (error) {
      lastError = error;
      batch.forEach(([key, value]) => {
        if (!pending.has(key)) pending.set(key, value);
      });
      throw error;
    } finally {
      inFlight = false;
      if (pending.size > 0 || rerunAfterFlight) {
        const goNow = immediateAfterFlight;
        rerunAfterFlight = false;
        immediateAfterFlight = false;
        if (goNow) {
          await run({ immediate: true });
        } else if (pending.size > 0) {
          armDebounce();
          notifyIdle();
        } else {
          notifyIdle();
        }
      } else {
        notifyIdle();
      }
    }
  }

  return {
    schedule(key, value) {
      pending.set(key, value);
      if (inFlight) {
        rerunAfterFlight = true;
        return;
      }
      armDebounce();
    },
    flush() {
      return run({ immediate: true });
    },
    hasPending() {
      return pending.size > 0 || inFlight || timer != null;
    },
    isInFlight() {
      return inFlight;
    },
    pendingKeys() {
      return [...pending.keys()];
    },
    lastError() {
      return lastError;
    },
  };
}
