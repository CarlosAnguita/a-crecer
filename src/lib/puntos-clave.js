export function hasPuntosClave(block) {
  return Boolean(block && Array.isArray(block.puntos_clave) && block.puntos_clave.length > 0);
}

export function isNonEmptyAnswer(texto) {
  return typeof texto === 'string' && texto.trim().length > 0;
}

export function isPuntosClaveUnlocked(block, respuesta) {
  if (!hasPuntosClave(block)) return true;
  if (!respuesta || typeof respuesta !== 'object') return false;
  if (respuesta.guardada !== true) return false;
  return isNonEmptyAnswer(respuesta.texto);
}

export function canRevealPuntosClave(block, respuesta) {
  return isPuntosClaveUnlocked(block, respuesta);
}
