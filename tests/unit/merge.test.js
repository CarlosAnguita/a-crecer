import { describe, expect, it } from 'vitest';
import { markCompletada, mergeRespuestas, pickNewer } from '../../src/lib/merge.js';

describe('fusión por actualizado_en', () => {
  it('se queda con la versión más reciente de cada bloque', () => {
    const local = {
      entrega_id: 'e1',
      actualizado_en: '2026-01-10T10:00:00.000Z',
      completada: false,
      respuestas: {
        quiz: { seleccion: { q1: 0 }, actualizado_en: '2026-01-10T10:00:00.000Z' },
        abierto: { texto: 'desde el PC', guardada: true, actualizado_en: '2026-01-10T12:00:00.000Z' },
      },
    };
    const remote = {
      entrega_id: 'e1',
      actualizado_en: '2026-01-10T11:00:00.000Z',
      completada: true,
      respuestas: {
        quiz: { seleccion: { q1: 1 }, actualizado_en: '2026-01-10T11:00:00.000Z' },
        abierto: { texto: 'desde el móvil', guardada: true, actualizado_en: '2026-01-10T11:30:00.000Z' },
        checklist: { marcados: { p1: true }, actualizado_en: '2026-01-10T11:00:00.000Z' },
      },
    };

    const merged = mergeRespuestas(local, remote);
    expect(merged.respuestas.quiz.seleccion.q1).toBe(1);
    expect(merged.respuestas.abierto.texto).toBe('desde el PC');
    expect(merged.respuestas.checklist.marcados.p1).toBe(true);
    expect(merged.completada).toBe(true);
  });

  it('no pisa un cambio local más nuevo aunque el documento remoto sea posterior en otro bloque', () => {
    const winner = pickNewer(
      { texto: 'local', actualizado_en: '2026-02-01T09:00:00.000Z' },
      { texto: 'remoto', actualizado_en: '2026-02-01T08:00:00.000Z' },
    );
    expect(winner.texto).toBe('local');
  });

  it('conserva bloques que solo existen en un dispositivo', () => {
    const merged = mergeRespuestas(
      {
        entrega_id: 'e1',
        actualizado_en: '2026-01-01T00:00:00.000Z',
        completada: false,
        respuestas: { a: { texto: 'solo local', actualizado_en: '2026-01-01T00:00:00.000Z' } },
      },
      {
        entrega_id: 'e1',
        actualizado_en: '2026-01-01T00:00:00.000Z',
        completada: false,
        respuestas: { b: { texto: 'solo remoto', actualizado_en: '2026-01-01T00:00:00.000Z' } },
      },
    );
    expect(merged.respuestas.a.texto).toBe('solo local');
    expect(merged.respuestas.b.texto).toBe('solo remoto');
  });
});

describe('marcar y desmarcar entrega completada', () => {
  it('alterna completada y actualiza actualizado_en', () => {
    const inicial = {
      entrega_id: 'e1',
      actualizado_en: '2026-01-01T00:00:00.000Z',
      completada: false,
      respuestas: { quiz: { seleccion: { q1: 1 }, actualizado_en: '2026-01-01T00:00:00.000Z' } },
    };

    const marcada = markCompletada(inicial, true);
    expect(marcada.completada).toBe(true);
    expect(marcada.entrega_id).toBe('e1');
    expect(marcada.respuestas.quiz.seleccion.q1).toBe(1);
    expect(Date.parse(marcada.actualizado_en)).toBeGreaterThan(Date.parse(inicial.actualizado_en));

    const desmarcada = markCompletada(marcada, false);
    expect(desmarcada.completada).toBe(false);
    expect(Date.parse(desmarcada.actualizado_en)).toBeGreaterThanOrEqual(Date.parse(marcada.actualizado_en));
  });
});
