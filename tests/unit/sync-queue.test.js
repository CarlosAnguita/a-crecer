import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSyncQueue, SYNC_DEBOUNCE_MS } from '../../src/lib/sync-queue.js';

describe('cola de sincronización con debounce', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('agrupa varios cambios rápidos de la misma semana en un único push', async () => {
    vi.useFakeTimers();
    const batches = [];
    const queue = createSyncQueue({
      debounceMs: SYNC_DEBOUNCE_MS,
      syncBatch: async (items) => {
        batches.push(items.map((item) => ({ ...item })));
      },
    });

    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1, n: 1 });
    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1, n: 2 });
    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1, n: 3 });

    expect(batches).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS - 1);
    expect(batches).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toEqual([{ mes: '2026-01', semana: 1, n: 3 }]);
  });

  it('flush inmediato envía lo pendiente sin esperar el debounce', async () => {
    vi.useFakeTimers();
    const batches = [];
    const queue = createSyncQueue({
      debounceMs: SYNC_DEBOUNCE_MS,
      syncBatch: async (items) => {
        batches.push(items);
      },
    });

    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1 });
    await queue.flush();
    expect(batches).toHaveLength(1);
    expect(queue.hasPending()).toBe(false);
  });

  it('si llegan cambios mientras una sync está en curso, los envía después en otro lote', async () => {
    vi.useFakeTimers();
    const batches = [];
    let releaseFirst;
    const firstGate = new Promise((resolve) => {
      releaseFirst = resolve;
    });

    const queue = createSyncQueue({
      debounceMs: SYNC_DEBOUNCE_MS,
      syncBatch: async (items) => {
        batches.push(items.map((item) => ({ ...item })));
        if (batches.length === 1) await firstGate;
      },
    });

    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1, n: 1 });
    const firstFlush = queue.flush();
    await Promise.resolve();
    expect(queue.isInFlight()).toBe(true);
    expect(batches).toHaveLength(1);

    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1, n: 2 });
    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1, n: 3 });
    expect(batches).toHaveLength(1);

    releaseFirst();
    await firstFlush;
    expect(queue.hasPending()).toBe(true);

    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(batches).toHaveLength(2);
    expect(batches[1]).toEqual([{ mes: '2026-01', semana: 1, n: 3 }]);
    expect(queue.hasPending()).toBe(false);
  });

  it('un flush durante una sync en curso espera y luego sube los cambios nuevos', async () => {
    vi.useFakeTimers();
    const batches = [];
    let releaseFirst;
    const firstGate = new Promise((resolve) => {
      releaseFirst = resolve;
    });

    const queue = createSyncQueue({
      debounceMs: SYNC_DEBOUNCE_MS,
      syncBatch: async (items) => {
        batches.push(items.map((item) => ({ ...item })));
        if (batches.length === 1) await firstGate;
      },
    });

    queue.schedule('2026-01.1', { mes: '2026-01', semana: 1, n: 1 });
    const firstFlush = queue.flush();
    await Promise.resolve();

    queue.schedule('2026-01.2', { mes: '2026-01', semana: 2, n: 1 });
    const secondFlush = queue.flush();

    releaseFirst();
    await firstFlush;
    await secondFlush;

    expect(batches).toHaveLength(2);
    expect(batches[1]).toEqual([{ mes: '2026-01', semana: 2, n: 1 }]);
    expect(queue.hasPending()).toBe(false);
  });
});
