import { DATA_OWNER, DATA_REPO, GITHUB_API } from './constants.js';

export class GitHubError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.body = body;
  }
}

function headers(token, extra = {}) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra,
  };
}

function contentsUrl(path) {
  const encoded = path
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  return `${GITHUB_API}/repos/${DATA_OWNER}/${DATA_REPO}/contents/${encoded}`;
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

export async function githubRequest(token, path, options = {}) {
  const response = await fetch(contentsUrl(path), {
    ...options,
    headers: headers(token, options.headers),
  });
  return response;
}

export async function getRepoFileMeta(token, path) {
  const response = await githubRequest(token, path);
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
