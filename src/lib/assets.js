import { getRepoFileBlob, getRepoFileText, resolveAssetPath } from './github.js';
import { sanitizeSvg } from './markdown.js';

const blobUrls = new Map();

function cacheKey(mode, path) {
  return `${mode}:${path}`;
}

export function revokeAssetUrls() {
  blobUrls.forEach((url) => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  });
  blobUrls.clear();
}

export async function loadDemoText(path) {
  const response = await fetch(`${import.meta.env.BASE_URL}demo/${path}`);
  if (!response.ok) throw new Error(`No se pudo cargar el recurso demo ${path}`);
  return response.text();
}

export async function loadDemoJson(path) {
  return JSON.parse(await loadDemoText(path));
}

export function demoAssetUrl(path) {
  return `${import.meta.env.BASE_URL}demo/${path}`;
}

export async function loadVisualAsset({ mes, src, formato, token, demo }) {
  const path = resolveAssetPath(mes, src);
  if (!path) return { kind: 'empty' };

  if (/^https?:\/\//i.test(path) && demo) {
    return { kind: 'url', url: path };
  }

  if (demo) {
    if (formato === 'svg' || (formato === 'animacion' && path.endsWith('.svg'))) {
      const text = await loadDemoText(path);
      return { kind: 'svg', svg: sanitizeSvg(text) };
    }
    return { kind: 'url', url: demoAssetUrl(path) };
  }

  if (!token) throw new Error('Hace falta el token para leer assets del repositorio privado.');

  if (formato === 'svg' || (formato === 'animacion' && path.endsWith('.svg'))) {
    const text = await getRepoFileText(token, path);
    if (text == null) throw new Error(`No se encontró el asset ${path}`);
    return { kind: 'svg', svg: sanitizeSvg(text) };
  }

  const key = cacheKey('blob', path);
  if (blobUrls.has(key)) return { kind: 'url', url: blobUrls.get(key) };
  const blob = await getRepoFileBlob(token, path);
  if (!blob) throw new Error(`No se encontró el asset ${path}`);
  const url = URL.createObjectURL(blob);
  blobUrls.set(key, url);
  return { kind: 'url', url };
}

export async function loadMermaidSource({ mes, src, codigo, token, demo }) {
  if (codigo) return codigo;
  const path = resolveAssetPath(mes, src);
  if (demo) return loadDemoText(path);
  const text = await getRepoFileText(token, path);
  if (text == null) throw new Error(`No se encontró el diagrama ${path}`);
  return text;
}
