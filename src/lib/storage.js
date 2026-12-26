import { STORAGE } from './constants.js';
import { normalizeRespuestas } from './merge.js';

function readJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getToken() {
  return localStorage.getItem(STORAGE.token) || '';
}

export function setToken(token) {
  const value = (token || '').trim();
  if (!value) localStorage.removeItem(STORAGE.token);
  else localStorage.setItem(STORAGE.token, value);
}

export function clearToken() {
  localStorage.removeItem(STORAGE.token);
}

export function getThemePreference() {
  return localStorage.getItem(STORAGE.theme);
}

export function setThemePreference(theme) {
  if (theme === 'light' || theme === 'dark') localStorage.setItem(STORAGE.theme, theme);
  else localStorage.removeItem(STORAGE.theme);
}

export function cacheKey(path) {
  return `${STORAGE.cachePrefix}${path}`;
}

export function getCache(path) {
  return readJson(cacheKey(path), null);
}

export function setCache(path, data) {
  writeJson(cacheKey(path), {
    guardado_en: new Date().toISOString(),
    data,
  });
}

export function readCacheData(path) {
  const entry = getCache(path);
  return entry && entry.data !== undefined ? entry.data : null;
}

export function respuestasKey(mes, semana) {
  return `${STORAGE.respuestasPrefix}${mes}.semana-${semana}`;
}

export function loadLocalRespuestas(mes, semana, entregaId = '') {
  return normalizeRespuestas(readJson(respuestasKey(mes, semana), null), entregaId);
}

export function saveLocalRespuestas(mes, semana, doc) {
  writeJson(respuestasKey(mes, semana), normalizeRespuestas(doc, doc && doc.entrega_id));
}

const syncListeners = new Set();

export function getSyncState() {
  return (
    readJson(STORAGE.sync, null) || {
      estado: 'inactivo',
      mensaje: 'Sin sincronizar todavía',
      ultima_sync: null,
      ultimo_error: null,
    }
  );
}

export function onSyncStateChange(listener) {
  syncListeners.add(listener);
  return () => syncListeners.delete(listener);
}

export function setSyncState(partial) {
  const next = { ...getSyncState(), ...partial };
  writeJson(STORAGE.sync, next);
  syncListeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      /* el indicador no debe romper el guardado */
    }
  });
  return next;
}

export function exportLocalBackup() {
  const dump = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith('acrecer.') && key !== STORAGE.token) {
      dump[key] = localStorage.getItem(key);
    }
  }
  return {
    app: 'a-crecer',
    exportado_en: new Date().toISOString(),
    datos: dump,
  };
}

export function importLocalBackup(payload) {
  if (!payload || payload.app !== 'a-crecer' || !payload.datos || typeof payload.datos !== 'object') {
    throw new Error('El archivo no es una copia local válida de A crecer.');
  }
  Object.entries(payload.datos).forEach(([key, value]) => {
    if (typeof key === 'string' && key.startsWith('acrecer.') && key !== STORAGE.token) {
      localStorage.setItem(key, String(value));
    }
  });
}

export function listLocalRespuestaKeys() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(STORAGE.respuestasPrefix)) keys.push(key);
  }
  return keys;
}
