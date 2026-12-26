import { getRepoFileSnapshot, GitHubError, putRepoFileJson } from './github.js';
import { mergeRespuestas, normalizeRespuestas } from './merge.js';
import {
  getToken,
  listLocalRespuestaKeys,
  loadLocalRespuestas,
  saveLocalRespuestas,
  setSyncState,
} from './storage.js';
import { STORAGE } from './constants.js';
import { createSyncQueue, SYNC_DEBOUNCE_MS } from './sync-queue.js';

function parseRespuestaKey(key) {
  const rest = key.slice(STORAGE.respuestasPrefix.length);
  const match = rest.match(/^(\d{4}-\d{2})\.semana-([1-4])$/);
  if (!match) return null;
  return { mes: match[1], semana: Number(match[2]) };
}

export function respuestasPath(mes, semana) {
  return `respuestas/${mes}/semana-${semana}.json`;
}

export { SYNC_DEBOUNCE_MS };

const afterSyncListeners = new Set();

export function onRespuestasSynced(listener) {
  afterSyncListeners.add(listener);
  return () => afterSyncListeners.delete(listener);
}

function notifySynced(mes, semana, merged) {
  afterSyncListeners.forEach((listener) => {
    try {
      listener({ mes, semana, merged });
    } catch {
      /* la UI no debe bloquear la cola */
    }
  });
}

export async function syncRespuestasSemana(mes, semana, { token = getToken(), retries = 3 } = {}) {
  if (!token) {
    return { skipped: true, reason: 'sin-token' };
  }
  if (!navigator.onLine) {
    setSyncState({
      estado: 'offline',
      mensaje: 'Pendiente offline',
    });
    return { skipped: true, reason: 'offline' };
  }

  const path = respuestasPath(mes, semana);
  let lastError = null;

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const local = loadLocalRespuestas(mes, semana);
      const snapshot = await getRepoFileSnapshot(token, path);
      const remote = snapshot.data;
      const merged = mergeRespuestas(local, remote);
      saveLocalRespuestas(mes, semana, merged);

      const sha = snapshot.exists ? snapshot.sha : undefined;
      if (snapshot.exists && !sha) {
        throw new GitHubError(
          'Invalid request. "sha" wasn\'t supplied.',
          422,
          { message: 'Invalid request. "sha" wasn\'t supplied.' },
        );
      }
      const remoteNormalized = remote ? normalizeRespuestas(remote) : null;
      const unchanged =
        remoteNormalized && JSON.stringify(remoteNormalized) === JSON.stringify(merged);

      if (!unchanged) {
        await putRepoFileJson(
          token,
          path,
          merged,
          sha,
          `Sincronizar respuestas ${mes} semana ${semana}`,
        );
      }

      setSyncState({
        estado: 'ok',
        mensaje: 'Sincronizado',
        ultima_sync: new Date().toISOString(),
        ultimo_error: null,
      });
      notifySynced(mes, semana, merged);
      return { ok: true, merged, uploaded: !unchanged };
    } catch (error) {
      lastError = error;
      const conflict =
        error instanceof GitHubError &&
        (error.status === 409 ||
          error.status === 422 ||
          /sha/i.test(error.message || ''));
      if (!conflict || attempt === retries) break;
    }
  }

  const message = lastError && lastError.message ? lastError.message : 'Error de sincronización';
  setSyncState({
    estado: 'error',
    mensaje: message,
    ultimo_error: message,
  });
  throw lastError;
}

async function syncBatch(items) {
  const token = getToken();
  if (!token) {
    setSyncState({
      estado: 'demo',
      mensaje: 'Modo demo: configura un token para sincronizar con a-crecer-data.',
    });
    return;
  }
  if (!navigator.onLine) {
    setSyncState({
      estado: 'offline',
      mensaje: 'Pendiente offline',
    });
    return;
  }

  setSyncState({
    estado: 'guardando',
    mensaje: 'Guardando…',
  });

  for (const item of items) {
    await syncRespuestasSemana(item.mes, item.semana, { token });
  }
}

const respuestaQueue = createSyncQueue({
  debounceMs: SYNC_DEBOUNCE_MS,
  syncBatch,
});

function weekKey(mes, semana) {
  return `${mes}.${semana}`;
}

export function scheduleRespuestaSync(mes, semana) {
  const token = getToken();
  if (!token) {
    setSyncState({
      estado: 'demo',
      mensaje: 'Guardado en este dispositivo (modo demo).',
    });
    return { scheduled: false, reason: 'sin-token' };
  }
  if (!navigator.onLine) {
    setSyncState({
      estado: 'offline',
      mensaje: 'Pendiente offline',
    });
    return { scheduled: false, reason: 'offline' };
  }
  setSyncState({
    estado: 'guardando',
    mensaje: 'Guardando…',
  });
  respuestaQueue.schedule(weekKey(mes, semana), { mes, semana });
  return { scheduled: true };
}

export async function flushRespuestaSync() {
  if (!respuestaQueue.hasPending()) {
    return { flushed: false };
  }
  await respuestaQueue.flush();
  return { flushed: true };
}

export async function syncAllRespuestas({ token = getToken() } = {}) {
  if (!token) {
    setSyncState({
      estado: 'demo',
      mensaje: 'Modo demo: configura un token para sincronizar con a-crecer-data.',
    });
    return { skipped: true, reason: 'sin-token' };
  }

  await flushRespuestaSync().catch(() => {});

  const keys = listLocalRespuestaKeys();
  const results = [];
  for (const key of keys) {
    const parsed = parseRespuestaKey(key);
    if (!parsed) continue;
    results.push(await syncRespuestasSemana(parsed.mes, parsed.semana, { token }));
  }

  if (keys.length === 0) {
    setSyncState({
      estado: 'ok',
      mensaje: 'Sincronizado',
      ultima_sync: new Date().toISOString(),
      ultimo_error: null,
    });
  }

  return { ok: true, results };
}

export async function saveAndSync(mes, semana, doc) {
  saveLocalRespuestas(mes, semana, doc);
  const scheduled = scheduleRespuestaSync(mes, semana);
  return { local: true, synced: false, scheduled: Boolean(scheduled.scheduled) };
}

export function bindSyncFlushOnHide() {
  const flush = () => {
    flushRespuestaSync().catch(() => {});
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}
