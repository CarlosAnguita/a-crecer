import { describe, expect, it } from 'vitest';
import { canRevealPuntosClave, isPuntosClaveUnlocked } from '../../src/lib/puntos-clave.js';

const bloque = {
  id: 'abierto-feynman',
  tipo: 'abierto',
  puntos_clave: ['uno', 'dos'],
};

describe('desbloqueo de puntos_clave', () => {
  it('permanece bloqueado sin respuesta guardada no vacía', () => {
    expect(isPuntosClaveUnlocked(bloque, null)).toBe(false);
    expect(isPuntosClaveUnlocked(bloque, { texto: 'borrador', guardada: false })).toBe(false);
    expect(isPuntosClaveUnlocked(bloque, { texto: '   ', guardada: true })).toBe(false);
  });

  it('se desbloquea tras guardar una respuesta no vacía', () => {
    expect(canRevealPuntosClave(bloque, { texto: 'Mi explicación', guardada: true })).toBe(true);
  });

  it('no bloquea un abierto que no trae puntos_clave', () => {
    expect(isPuntosClaveUnlocked({ id: 'x', tipo: 'abierto' }, null)).toBe(true);
  });
});
