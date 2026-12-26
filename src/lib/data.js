import { DEMO_MES } from './constants.js';
import { loadDemoJson } from './assets.js';
import { getRepoFileJson, getRepoFileSnapshot } from './github.js';
import { formatSchemaErrors, validateEntrega, validateIndex, validateTema } from './schema.js';
import { mergeRespuestas } from './merge.js';
import { getToken, loadLocalRespuestas, readCacheData, saveLocalRespuestas, setCache } from './storage.js';

function assertValid(result, label) {
  if (!result.ok) {
    throw new Error(`${label} no cumple el esquema:\n${formatSchemaErrors(result)}`);
  }
}

export function isDemoMode() {
  return !getToken();
}

async function loadRemoteOrCache(path, loader) {
  const token = getToken();
  if (token && navigator.onLine) {
    try {
      const data = await loader(token, path);
      if (data != null) {
        setCache(path, data);
        return data;
      }
    } catch (error) {
      const cached = readCacheData(path);
      if (cached != null) return cached;
      throw error;
    }
  }
  const cached = readCacheData(path);
  if (cached != null) return cached;
  return null;
}

export async function loadIndex() {
  if (isDemoMode()) {
    const data = await loadDemoJson('index.json');
    assertValid(validateIndex(data), 'index.json demo');
    return { data, demo: true };
  }
  const data = await loadRemoteOrCache('index.json', getRepoFileJson);
  if (!data) {
    const demo = await loadDemoJson('index.json');
    return { data: demo, demo: true, fallback: true };
  }
  assertValid(validateIndex(data), 'index.json');
  return { data, demo: false };
}

export async function loadTema(mes) {
  const path = `temas/${mes}/tema.json`;
  if (isDemoMode()) {
    const data = await loadDemoJson(path);
    assertValid(validateTema(data), path);
    return { data, demo: true };
  }
  const data = await loadRemoteOrCache(path, getRepoFileJson);
  if (!data) throw new Error(`No se encontró ${path}`);
  assertValid(validateTema(data), path);
  return { data, demo: false };
}

export async function loadEntrega(mes, semana) {
  const path = `temas/${mes}/semana-${semana}.json`;
  if (isDemoMode()) {
    const data = await loadDemoJson(path);
    assertValid(validateEntrega(data), path);
    return { data, demo: true };
  }
  const data = await loadRemoteOrCache(path, getRepoFileJson);
  if (!data) throw new Error(`No se encontró ${path}`);
  assertValid(validateEntrega(data), path);
  return { data, demo: false };
}

export async function loadFeedback(mes, semana) {
  const path = `feedback/${mes}/semana-${semana}.json`;
  if (isDemoMode()) {
    try {
      return { data: await loadDemoJson(path), demo: true };
    } catch {
      return { data: { entrega_id: '', comentarios: [] }, demo: true };
    }
  }
  const data = await loadRemoteOrCache(path, getRepoFileJson);
  return { data: data || { entrega_id: '', comentarios: [] }, demo: false };
}

export async function loadRespuestas(mes, semana, entregaId) {
  const local = loadLocalRespuestas(mes, semana, entregaId);
  if (isDemoMode()) return local;
  const token = getToken();
  if (!token || !navigator.onLine) return local;
  try {
    const snapshot = await getRepoFileSnapshot(token, `respuestas/${mes}/semana-${semana}.json`);
    const remote = snapshot.data;
    if (!remote) return local;
    const merged = mergeRespuestas(local, remote);
    saveLocalRespuestas(mes, semana, merged);
    return merged;
  } catch {
    return local;
  }
}

export function activeTemaId(index) {
  const temas = (index && index.temas) || [];
  const activo = temas.find((tema) => tema.estado === 'activo');
  if (activo) return activo.id;
  return temas[0] ? temas[0].id : DEMO_MES;
}

export function bloquesDisponibles(index) {
  const set = new Set();
  ((index && index.temas) || []).forEach((tema) => {
    if (tema.bloque) set.add(tema.bloque);
  });
  return [...set];
}
