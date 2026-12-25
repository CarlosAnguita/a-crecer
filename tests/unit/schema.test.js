import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateEntrega, validateIndex, validateTema } from '../../src/lib/schema.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../public/demo');

function readJson(path) {
  return JSON.parse(readFileSync(join(root, path), 'utf8'));
}

describe('validación de esquema', () => {
  it('acepta el index demo', () => {
    const result = validateIndex(readJson('index.json'));
    expect(result.ok).toBe(true);
  });

  it('acepta el tema demo y la entrega de la semana 1', () => {
    expect(validateTema(readJson('temas/2026-01/tema.json')).ok).toBe(true);
    const entrega = readJson('temas/2026-01/semana-1.json');
    const result = validateEntrega(entrega);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    const tipos = new Set(entrega.bloques.map((bloque) => bloque.tipo));
    expect([...tipos].sort()).toEqual(
      ['abierto', 'callout', 'checklist', 'diagnostico', 'quiz', 'texto', 'visual'].sort(),
    );
  });

  it('rechaza una entrega sin schema_version 1 o con tipo incoherente', () => {
    const entrega = readJson('temas/2026-01/semana-1.json');
    expect(validateEntrega({ ...entrega, schema_version: 2 }).ok).toBe(false);
    expect(validateEntrega({ ...entrega, tipo: 'practica' }).ok).toBe(false);
  });

  it('rechaza un quiz con índice correcto fuera de rango', () => {
    const entrega = readJson('temas/2026-01/semana-1.json');
    const bloques = entrega.bloques.map((bloque) => {
      if (bloque.tipo !== 'quiz') return bloque;
      return {
        ...bloque,
        preguntas: bloque.preguntas.map((pregunta, index) =>
          index === 0 ? { ...pregunta, correcta: 99 } : pregunta,
        ),
      };
    });
    expect(validateEntrega({ ...entrega, bloques }).ok).toBe(false);
  });
});
