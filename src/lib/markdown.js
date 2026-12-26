import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({
  gfm: true,
  breaks: false,
});

const PURIFY_HTML = {
  USE_PROFILES: { html: true },
  ADD_ATTR: ['target', 'rel'],
};

const PURIFY_SVG = {
  USE_PROFILES: { svg: true, svgFilters: true },
  ADD_TAGS: ['style'],
  ADD_ATTR: ['xmlns', 'viewBox', 'fill', 'stroke', 'class', 'id'],
};

const REF_PATTERN = /\[ref:([A-Za-z0-9._:-]+)\]/g;

export function indexFuentes(fuentes) {
  const list = Array.isArray(fuentes) ? fuentes : [];
  const byId = new Map();
  list.forEach((fuente, index) => {
    if (fuente && typeof fuente.id === 'string' && fuente.id.trim()) {
      byId.set(fuente.id.trim(), { ...fuente, numero: index + 1 });
    }
  });
  return { list, byId };
}

function injectRefChips(html, fuentes) {
  const { byId } = indexFuentes(fuentes);
  return String(html || '').replace(REF_PATTERN, (_, id) => {
    const fuente = byId.get(id);
    const numero = fuente ? fuente.numero : '?';
    const title = fuente ? fuente.titulo : id;
    return `<button type="button" class="ref-chip" data-ref-open="${escapeHtml(id)}" data-testid="ref-chip" title="${escapeHtml(title)}" aria-label="Ver referencia: ${escapeHtml(title)}">[${numero}]</button>`;
  });
}

export function renderMarkdown(markdown, options = {}) {
  const raw = marked.parse(markdown || '', { async: false });
  const clean = DOMPurify.sanitize(raw, PURIFY_HTML);
  const wrapper = document.createElement('div');
  wrapper.innerHTML = clean;
  wrapper.querySelectorAll('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });
  const html = wrapper.innerHTML;
  return options.fuentes ? injectRefChips(html, options.fuentes) : html;
}

export function sanitizeSvg(svgText) {
  return DOMPurify.sanitize(svgText || '', PURIFY_SVG);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
