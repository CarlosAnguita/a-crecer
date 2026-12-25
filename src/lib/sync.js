import { getRepoFileJson, getRepoFileMeta, GitHubError, putRepoFileJson } from './github.js';
import { mergeRespuestas, normalizeRespuestas } from './merge.js';
import {
  getToken,
  listLocalRespuestaKeys,
  loadLocalRespuestas,
  saveLocalRespuestas,
  setSyncState,
} from './storage.js';
import { STORAGE } from './constants.js';

function parseRespuestaKey(key) {
  const rest = key.slice(STORAGE.respuestasPrefix.length);
  const match = rest.match(/^(\d{4}-\d{2})\.semana-([1-4])$/);
  if (!match) return null;
  return { mes: match[1], semana: Number(match[2]) };
}

export function respuestasPath(mes, semana) {
  return `respuestas/${mes}/semana-${semana}.json`;
}

export async function syncRespuestasSemana(mes, semana, { token = getToken(), retries = 3 } = {}) {
  if (!token) {
    return { skipped: true, reason: 'sin-token' };
  }
  if (!navigator.onLine) {
    setSyncState({
      estado: 'offline',
      mensaje: 'Sin conexión: los cambios quedan guardados en este dispositivo.',
    });
    return { skipped: true, reason: 'offline' };
  }

  const path = respuestasPath(mes, semana);
  let lastError = null;

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const local = loadLocalRespuestas(mes, semana);
      const remote = await getRepoFileJson(token, path);
      const merged = mergeRespuestas(local, remote);
      saveLocalRespuestas(mes, semana, merged);

      const meta = await getRepoFileMeta(token, path);
      const sha = meta && meta.sha ? meta.sha : undefined;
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
        mensaje: `Sincronizado ${mes} · semana ${semana}`,
        ultima_sync: new Date().toISOString(),
        ultimo_error: null,
      });
      return { ok: true, merged, uploaded: !unchanged };
    } catch (error) {
      lastError = error;
      const conflict = error instanceof GitHubError && (error.status === 409 || error.status === 422);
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

export async function syncAllRespuestas({ token = getToken() } = {}) {
  if (!token) {
    setSyncState({
      estado: 'demo',
      mensaje: 'Modo demo: configura un token para sincronizar con a-crecer-data.',
    });
    return { skipped: true, reason: 'sin-token' };
  }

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
      mensaje: 'No había respuestas locales pendientes.',
      ultima_sync: new Date().toISOString(),
      ultimo_error: null,
    });
  }

  return { ok: true, results };
}

export async function saveAndSync(mes, semana, doc) {
  saveLocalRespuestas(mes, semana, doc);
  const token = getToken();
  if (!token || !navigator.onLine) {
    setSyncState({
      estado: token ? 'offline' : 'demo',
      mensaje: token
        ? 'Guardado en este dispositivo. Se sincronizará al recuperar la conexión.'
        : 'Guardado en este dispositivo (modo demo).',
    });
    return { local: true, synced: false };
  }
  try {
    await syncRespuestasSemana(mes, semana, { token });
    return { local: true, synced: true };
  } catch (error) {
    return { local: true, synced: false, error };
  }
}
