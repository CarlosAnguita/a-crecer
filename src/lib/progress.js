import { loadLocalRespuestas } from './storage.js';

export function weekProgress(mes, semana) {
  const doc = loadLocalRespuestas(mes, semana);
  return {
    completada: Boolean(doc.completada),
    tieneRespuestas: Object.keys(doc.respuestas || {}).length > 0,
  };
}

export function temaProgress(tema) {
  const semanas = [1, 2, 3, 4].map((semana) => {
    const publicada = Array.isArray(tema.semanas)
      ? tema.semanas.some((item) => Number(item.semana || item) === semana)
      : false;
    const progress = weekProgress(tema.id, semana);
    return { semana, publicada, ...progress };
  });
  const publicadas = semanas.filter((item) => item.publicada).length;
  const completadas = semanas.filter((item) => item.publicada && item.completada).length;
  return {
    semanas,
    publicadas,
    completadas,
    porcentaje: publicadas === 0 ? 0 : Math.round((completadas / publicadas) * 100),
  };
}

export function overallProgress(temas) {
  const list = Array.isArray(temas) ? temas : [];
  let publicadas = 0;
  let completadas = 0;
  list.forEach((tema) => {
    const progress = temaProgress(tema);
    publicadas += progress.publicadas;
    completadas += progress.completadas;
  });
  return {
    temas: list.length,
    publicadas,
    completadas,
    porcentaje: publicadas === 0 ? 0 : Math.round((completadas / publicadas) * 100),
  };
}
