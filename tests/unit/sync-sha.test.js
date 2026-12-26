import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function encodeBase64(text) {
  return Buffer.from(text, 'utf8').toString('base64');
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 404 ? 'Not Found' : 'OK',
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

describe('sincronización de respuestas existentes y sha', () => {
  let store;
  let fetchMock;
  let currentSha;
  let remoteDoc;
  let putBodies;
  let getCalls;

  beforeEach(async () => {
    store = new Map();
    currentSha = 'sha-actual-1';
    remoteDoc = {
      entrega_id: 'demo-2026-01-semana-1',
      actualizado_en: '2026-01-10T10:00:00.000Z',
      completada: false,
      respuestas: {
        quiz: { tipo: 'quiz', seleccion: { q1: 0 }, actualizado_en: '2026-01-10T10:00:00.000Z' },
      },
    };
    putBodies = [];
    getCalls = [];

    vi.stubGlobal('localStorage', {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      clear: () => store.clear(),
      key: (index) => [...store.keys()][index] ?? null,
      get length() {
        return store.size;
      },
    });
    vi.stubGlobal('navigator', { onLine: true });

    fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url);
      const method = options.method || 'GET';
      const headers = options.headers || {};
      getCalls.push({ href, method, headers, cache: options.cache });

      if (method === 'GET') {
        expect(href).toContain('/contents/respuestas/2026-01/semana-1.json');
        expect(href).toContain('nocache=');
        expect(options.cache).toBe('no-store');
        expect(headers.Accept).toBe('application/vnd.github+json');
        expect(headers['Cache-Control']).toBeUndefined();
        expect(headers.Pragma).toBeUndefined();
        return jsonResponse(200, {
          sha: currentSha,
          encoding: 'base64',
          content: encodeBase64(`${JSON.stringify(remoteDoc, null, 2)}\n`),
        });
      }

      if (method === 'PUT') {
        const body = JSON.parse(options.body);
        putBodies.push(body);
        if (!body.sha) {
          return jsonResponse(422, { message: 'Invalid request. "sha" wasn\'t supplied.' });
        }
        if (body.sha !== currentSha) {
          return jsonResponse(409, { message: 'is at ' + currentSha + ' but expected ' + body.sha });
        }
        currentSha = `sha-actual-${putBodies.length + 1}`;
        remoteDoc = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
        return jsonResponse(200, { content: { sha: currentSha } });
      }

      return jsonResponse(500, { message: 'método no esperado' });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { setToken, saveLocalRespuestas } = await import('../../src/lib/storage.js');
    setToken('github_pat_test');
    saveLocalRespuestas('2026-01', 1, {
      entrega_id: 'demo-2026-01-semana-1',
      actualizado_en: '2026-01-11T12:00:00.000Z',
      completada: true,
      respuestas: {
        quiz: { tipo: 'quiz', seleccion: { q1: 1 }, actualizado_en: '2026-01-11T12:00:00.000Z' },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('al actualizar un archivo existente el PUT incluye el sha fresco', async () => {
    const { syncRespuestasSemana } = await import('../../src/lib/sync.js');
    const result = await syncRespuestasSemana('2026-01', 1);
    expect(result.ok).toBe(true);
    expect(result.uploaded).toBe(true);
    expect(putBodies).toHaveLength(1);
    expect(putBodies[0].sha).toBe('sha-actual-1');
    expect(getCalls.filter((call) => call.method === 'GET').length).toBeGreaterThan(0);
    expect(getCalls.every((call) => call.method !== 'GET' || call.headers.Accept === 'application/vnd.github+json')).toBe(
      true,
    );
  });

  it('si el PUT responde 422 por sha ausente, relee el sha y reintenta', async () => {
    let putCount = 0;
    fetchMock.mockImplementation(async (url, options = {}) => {
      const method = options.method || 'GET';
      if (method === 'GET') {
        return jsonResponse(200, {
          sha: currentSha,
          encoding: 'base64',
          content: encodeBase64(`${JSON.stringify(remoteDoc, null, 2)}\n`),
        });
      }
      const body = JSON.parse(options.body);
      putBodies.push(body);
      putCount += 1;
      if (putCount === 1) {
        return jsonResponse(422, { message: 'Invalid request. "sha" wasn\'t supplied.' });
      }
      expect(body.sha).toBe(currentSha);
      currentSha = 'sha-despues-retry';
      return jsonResponse(200, { content: { sha: currentSha } });
    });

    const { syncRespuestasSemana } = await import('../../src/lib/sync.js');
    const result = await syncRespuestasSemana('2026-01', 1);
    expect(result.ok).toBe(true);
    expect(putBodies.length).toBe(2);
    expect(putBodies[1].sha).toBe('sha-actual-1');
  });

  it('si el PUT responde 409, vuelve a leer el sha y fusiona antes de subir', async () => {
    let putCount = 0;
    fetchMock.mockImplementation(async (url, options = {}) => {
      const method = options.method || 'GET';
      if (method === 'GET') {
        return jsonResponse(200, {
          sha: currentSha,
          encoding: 'base64',
          content: encodeBase64(`${JSON.stringify(remoteDoc, null, 2)}\n`),
        });
      }
      const body = JSON.parse(options.body);
      putBodies.push(body);
      putCount += 1;
      if (putCount === 1) {
        currentSha = 'sha-conflicto-2';
        remoteDoc = {
          ...remoteDoc,
          actualizado_en: '2026-01-12T08:00:00.000Z',
          respuestas: {
            ...remoteDoc.respuestas,
            checklist: {
              tipo: 'checklist',
              marcados: { p1: true },
              actualizado_en: '2026-01-12T08:00:00.000Z',
            },
          },
        };
        return jsonResponse(409, { message: 'sha mismatch' });
      }
      expect(body.sha).toBe('sha-conflicto-2');
      return jsonResponse(200, { content: { sha: 'sha-ok' } });
    });

    const { syncRespuestasSemana } = await import('../../src/lib/sync.js');
    const result = await syncRespuestasSemana('2026-01', 1);
    expect(result.ok).toBe(true);
    expect(putBodies).toHaveLength(2);
    expect(putBodies[1].sha).toBe('sha-conflicto-2');
    const uploaded = JSON.parse(Buffer.from(putBodies[1].content, 'base64').toString('utf8'));
    expect(uploaded.respuestas.checklist.marcados.p1).toBe(true);
    expect(uploaded.respuestas.quiz.seleccion.q1).toBe(1);
  });
});
