import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const FORBIDDEN_CORS_HEADERS = ['cache-control', 'pragma', 'expires'];

const ALLOWED_CORS_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'x-github-api-version',
]);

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
    blob: async () => body,
  };
}

function headerEntries(headers) {
  if (!headers) return [];
  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    return [...headers.entries()];
  }
  return Object.entries(headers);
}

function assertGitHubCorsSafe(call) {
  const href = String(call.url);
  expect(href.startsWith('https://api.github.com/')).toBe(true);

  const entries = headerEntries(call.options.headers);
  const names = entries.map(([name]) => name.toLowerCase());

  for (const forbidden of FORBIDDEN_CORS_HEADERS) {
    expect(names, `${href} no debe enviar ${forbidden}`).not.toContain(forbidden);
  }

  for (const name of names) {
    expect(
      ALLOWED_CORS_HEADERS.has(name),
      `${href} envió la cabecera no permitida por CORS: ${name}`,
    ).toBe(true);
  }
}

describe('cabeceras CORS hacia api.github.com', () => {
  let calls;

  beforeEach(() => {
    calls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, options = {}) => {
        calls.push({ url, options });
        const href = String(url);
        const method = options.method || 'GET';
        const accept = String((options.headers && options.headers.Accept) || '');

        if (href === 'https://api.github.com/repos/CarlosAnguita/a-crecer-data') {
          return jsonResponse(200, { full_name: 'CarlosAnguita/a-crecer-data', private: true });
        }

        if (method === 'PUT') {
          return jsonResponse(200, { content: { sha: 'sha-put' } });
        }

        if (accept.includes('raw')) {
          return jsonResponse(200, '{"ok":true}');
        }

        return jsonResponse(200, {
          sha: 'sha-fresco',
          encoding: 'base64',
          content: encodeBase64('{"ok":true}\n'),
        });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('ninguna llamada a api.github.com envía Cache-Control, Pragma, Expires ni otras cabeceras prohibidas por CORS', async () => {
    const github = await import('../../src/lib/github.js');
    const token = 'github_pat_test';
    const path = 'respuestas/2026-01/semana-1.json';

    await github.getRepoFileMeta(token, path);
    await github.getRepoFileText(token, 'index.json');
    await github.getRepoFileJson(token, 'index.json');
    await github.getRepoFileSnapshot(token, path);
    await github.getRepoFileBlob(token, 'temas/2026-01/assets/mapa-mes.svg');
    await github.putRepoFileJson(token, path, { ok: true }, 'sha-fresco', 'sync');
    await github.testConnection(token);
    await github.githubRequest(token, path, {
      bustCache: true,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
        Expires: '0',
      },
    });

    expect(calls.length).toBeGreaterThan(6);
    calls.forEach(assertGitHubCorsSafe);

    const snapshotGets = calls.filter(
      (call) =>
        String(call.url).includes('/contents/respuestas/2026-01/semana-1.json') &&
        (call.options.method || 'GET') === 'GET',
    );
    expect(snapshotGets.length).toBeGreaterThan(0);
    snapshotGets.forEach((call) => {
      expect(call.options.cache).toBe('no-store');
    });
  });
});
