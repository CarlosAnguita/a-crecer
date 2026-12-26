import { DATA_OWNER, DATA_REPO, GITHUB_API } from './constants.js';

export class GitHubError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.body = body;
  }
}

const GITHUB_CORS_ALLOWED_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'x-github-api-version',
]);

function headers(token, extra = {}) {
  const merged = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra,
  };
  return Object.fromEntries(
    Object.entries(merged).filter(([name]) => GITHUB_CORS_ALLOWED_HEADERS.has(name.toLowerCase())),
  );
}

function contentsUrl(path, { bustCache = false } = {}) {
  const encoded = path
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  const url = `${GITHUB_API}/repos/${DATA_OWNER}/${DATA_REPO}/contents/${encoded}`;
  if (!bustCache) return url;
  return `${url}?nocache=${Date.now()}`;
}

async function parseError(response) {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = await response.text().catch(() => null);
  }
  const message =
    (body && body.message) || `GitHub respondió ${response.status} ${response.statusText}`;
  throw new GitHubError(message, response.status, body);
}

function decodeGitHubContent(meta) {
  if (!meta || meta.content == null) return '';
  if (meta.encoding && meta.encoding !== 'base64') return String(meta.content);
  const cleaned = String(meta.content).replace(/\s/g, '');
  if (!cleaned) return '';
  const binary = atob(cleaned);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export async function githubRequest(token, path, options = {}) {
  const { bustCache = false, cache, headers: extraHeaders, ...rest } = options;
  const response = await fetch(contentsUrl(path, { bustCache }), {
    cache: cache || (bustCache ? 'no-store' : 'default'),
    ...rest,
    headers: headers(token, extraHeaders),
  });
  return response;
}

export async function getRepoFileMeta(token, path) {
  const response = await githubRequest(token, path, {
    bustCache: true,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
    },
  });
  if (response.status === 404) return null;
  if (!response.ok) await parseError(response);
  return response.json();
}

export async function getRepoFileText(token, path) {
  const response = await githubRequest(token, path, {
    headers: { Accept: 'application/vnd.github.raw' },
  });
  if (response.status === 404) return null;
  if (!response.ok) await parseError(response);
  return response.text();
}

export async function getRepoFileJson(token, path) {
  const text = await getRepoFileText(token, path);
  if (text == null) return null;
  return JSON.parse(text);
}

export async function getRepoFileSnapshot(token, path) {
  const response = await githubRequest(token, path, {
    bustCache: true,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
    },
  });
  if (response.status === 404) {
    return { exists: false, sha: null, data: null };
  }
  if (!response.ok) await parseError(response);

  const meta = await response.json();
  const sha = meta && typeof meta.sha === 'string' && meta.sha ? meta.sha : null;
  if (!sha) {
    throw new GitHubError(
      'GitHub no devolvió el sha actual del archivo. Reintenta la sincronización.',
      response.status,
      meta,
    );
  }

  let text = decodeGitHubContent(meta);
  if (!text && sha) {
    const raw = await githubRequest(token, path, {
      bustCache: true,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github.raw',
      },
    });
    if (!raw.ok) await parseError(raw);
    text = await raw.text();
  }

  return {
    exists: true,
    sha,
    data: text ? JSON.parse(text) : null,
  };
}

export async function getRepoFileBlob(token, path) {
  const response = await githubRequest(token, path, {
    headers: { Accept: 'application/vnd.github.raw' },
  });
  if (response.status === 404) return null;
  if (!response.ok) await parseError(response);
  return response.blob();
}

function encodeBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export async function putRepoFileJson(token, path, data, sha, message) {
  const body = {
    message: message || `Actualizar ${path}`,
    content: encodeBase64(`${JSON.stringify(data, null, 2)}\n`),
  };
  if (sha) body.sha = sha;
  const response = await githubRequest(token, path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) await parseError(response);
  return response.json();
}

export async function testConnection(token) {
  const response = await fetch(`${GITHUB_API}/repos/${DATA_OWNER}/${DATA_REPO}`, {
    headers: headers(token),
    cache: 'no-store',
  });
  if (!response.ok) await parseError(response);
  const repo = await response.json();
  const index = await getRepoFileJson(token, 'index.json');
  return {
    ok: true,
    privado: Boolean(repo.private),
    nombre: repo.full_name,
    tieneIndex: Boolean(index),
  };
}

export function resolveAssetPath(mes, src) {
  if (!src) return '';
  if (/^https?:\/\//i.test(src) || src.startsWith('blob:') || src.startsWith('data:')) return src;
  const clean = src.replace(/^\.\//, '');
  if (clean.startsWith('temas/')) return clean;
  if (clean.startsWith('assets/')) return `temas/${mes}/${clean}`;
  return `temas/${mes}/${clean}`;
}
