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

export function renderMarkdown(markdown) {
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
  return wrapper.innerHTML;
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
