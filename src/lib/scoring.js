export function scoreQuiz(preguntas, seleccion) {
  const items = Array.isArray(preguntas) ? preguntas : [];
  const answers = seleccion && typeof seleccion === 'object' ? seleccion : {};
  let correctas = 0;
  const detalle = items.map((pregunta) => {
    const elegida = answers[pregunta.id];
    const acierto = Number.isInteger(elegida) && elegida === pregunta.correcta;
    if (acierto) correctas += 1;
    return {
      id: pregunta.id,
      elegida: Number.isInteger(elegida) ? elegida : null,
      correcta: pregunta.correcta,
      acierto,
    };
  });
  const total = items.length;
  return {
    correctas,
    total,
    porcentaje: total === 0 ? 0 : Math.round((correctas / total) * 100),
    detalle,
    completo: detalle.every((item) => item.elegida !== null),
  };
}

export function scoreDiagnostico(bloque, valores) {
  const items = Array.isArray(bloque && bloque.items) ? bloque.items : [];
  const answers = valores && typeof valores === 'object' ? valores : {};
  const min = bloque && bloque.escala ? Number(bloque.escala.min) : 0;
  const max = bloque && bloque.escala ? Number(bloque.escala.max) : 0;
  let puntuacion = 0;
  let respondidos = 0;

  for (const item of items) {
    const raw = answers[item.id];
    if (raw === undefined || raw === null || raw === '') continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    const clamped = Math.min(max, Math.max(min, value));
    puntuacion += clamped;
    respondidos += 1;
  }

  const rangos = Array.isArray(bloque && bloque.rangos) ? bloque.rangos : [];
  const rango =
    respondidos === items.length
      ? rangos.find((entry) => puntuacion >= entry.min && puntuacion <= entry.max) || null
      : null;

  return {
    puntuacion,
    respondidos,
    total: items.length,
    maximo: items.length * max,
    minimo: items.length * min,
    completo: items.length > 0 && respondidos === items.length,
    rango,
  };
}

export function scoreChecklist(pasos, marcados) {
  const items = Array.isArray(pasos) ? pasos : [];
  const done = marcados && typeof marcados === 'object' ? marcados : {};
  const completados = items.filter((paso) => Boolean(done[paso.id])).length;
  const total = items.length;
  return {
    completados,
    total,
    porcentaje: total === 0 ? 0 : Math.round((completados / total) * 100),
  };
}
