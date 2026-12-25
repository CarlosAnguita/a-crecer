import { describe, expect, it } from 'vitest';
import { scoreDiagnostico, scoreQuiz } from '../../src/lib/scoring.js';

const preguntas = [
  { id: 'q1', correcta: 1 },
  { id: 'q2', correcta: 0 },
  { id: 'q3', correcta: 2 },
];

const diagnostico = {
  escala: { min: 1, max: 4, etiquetas: ['a', 'b', 'c', 'd'] },
  items: [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }],
  rangos: [
    { min: 3, max: 6, nivel: 'Arranque', resumen: 'bajo' },
    { min: 7, max: 9, nivel: 'En marcha', resumen: 'medio' },
    { min: 10, max: 12, nivel: 'Sólido', resumen: 'alto' },
  ],
};

describe('puntuaciones', () => {
  it('calcula aciertos, porcentaje y si el quiz está completo', () => {
    const parcial = scoreQuiz(preguntas, { q1: 1, q2: 2 });
    expect(parcial.correctas).toBe(1);
    expect(parcial.completo).toBe(false);

    const total = scoreQuiz(preguntas, { q1: 1, q2: 0, q3: 2 });
    expect(total).toMatchObject({ correctas: 3, total: 3, porcentaje: 100, completo: true });
  });

  it('suma el diagnóstico y elige el rango solo cuando está completo', () => {
    const incompleto = scoreDiagnostico(diagnostico, { d1: 4, d2: 4 });
    expect(incompleto.completo).toBe(false);
    expect(incompleto.rango).toBeNull();

    const completo = scoreDiagnostico(diagnostico, { d1: 4, d2: 3, d3: 4 });
    expect(completo.puntuacion).toBe(11);
    expect(completo.rango.nivel).toBe('Sólido');
  });
});
