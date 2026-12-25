function toTime(value) {
  if (!value) return 0;
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

export function pickNewer(localEntry, remoteEntry) {
  if (!localEntry && !remoteEntry) return null;
  if (!localEntry) return clone(remoteEntry);
  if (!remoteEntry) return clone(localEntry);
  const localTime = toTime(localEntry.actualizado_en);
  const remoteTime = toTime(remoteEntry.actualizado_en);
  if (remoteTime > localTime) return clone(remoteEntry);
  return clone(localEntry);
}

export function mergeRespuestas(localDoc, remoteDoc) {
  const local = localDoc && typeof localDoc === 'object' ? localDoc : null;
  const remote = remoteDoc && typeof remoteDoc === 'object' ? remoteDoc : null;

  if (!local && !remote) {
    return {
      entrega_id: '',
      actualizado_en: new Date(0).toISOString(),
      completada: false,
      respuestas: {},
    };
  }
  if (!local) return normalizeRespuestas(remote);
  if (!remote) return normalizeRespuestas(local);

  const merged = {
    entrega_id: local.entrega_id || remote.entrega_id,
    actualizado_en: local.actualizado_en,
    completada: Boolean(local.completada),
    respuestas: {},
  };

  const keys = new Set([
    ...Object.keys(local.respuestas || {}),
    ...Object.keys(remote.respuestas || {}),
  ]);

  for (const key of keys) {
    merged.respuestas[key] = pickNewer(
      local.respuestas ? local.respuestas[key] : null,
      remote.respuestas ? remote.respuestas[key] : null,
    );
  }

  const localTime = toTime(local.actualizado_en);
  const remoteTime = toTime(remote.actualizado_en);
  if (remoteTime > localTime) {
    merged.actualizado_en = remote.actualizado_en;
    merged.completada = Boolean(remote.completada);
  } else if (localTime > remoteTime) {
    merged.actualizado_en = local.actualizado_en;
    merged.completada = Boolean(local.completada);
  } else {
    merged.actualizado_en = local.actualizado_en || remote.actualizado_en;
    merged.completada = Boolean(local.completada || remote.completada);
  }

  const latestBlockTime = Object.values(merged.respuestas).reduce((max, entry) => {
    return Math.max(max, toTime(entry && entry.actualizado_en));
  }, toTime(merged.actualizado_en));

  if (latestBlockTime > toTime(merged.actualizado_en)) {
    merged.actualizado_en = new Date(latestBlockTime).toISOString();
  }

  return merged;
}

export function normalizeRespuestas(doc, entregaId = '') {
  const source = doc && typeof doc === 'object' ? doc : {};
  return {
    entrega_id: source.entrega_id || entregaId,
    actualizado_en: source.actualizado_en || new Date(0).toISOString(),
    completada: Boolean(source.completada),
    respuestas: source.respuestas && typeof source.respuestas === 'object' ? clone(source.respuestas) : {},
  };
}

export function touchRespuesta(doc, bloqueId, payload) {
  const next = normalizeRespuestas(doc, doc && doc.entrega_id);
  const actualizado_en = new Date().toISOString();
  next.respuestas[bloqueId] = {
    ...(next.respuestas[bloqueId] || {}),
    ...payload,
    actualizado_en,
  };
  next.actualizado_en = actualizado_en;
  return next;
}

export function markCompletada(doc, completada = true) {
  const next = normalizeRespuestas(doc, doc && doc.entrega_id);
  next.completada = Boolean(completada);
  next.actualizado_en = new Date().toISOString();
  return next;
}
