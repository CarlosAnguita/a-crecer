import { escapeHtml, indexFuentes, renderMarkdown } from '../lib/markdown.js';

let refState = null;

function ensureDialog() {
  let dialog = document.querySelector('[data-testid="ref-viewer"]');
  if (dialog) return dialog;

  dialog = document.createElement('div');
  dialog.className = 'ref-viewer';
  dialog.dataset.testid = 'ref-viewer';
  dialog.setAttribute('role', 'dialog');
  dialog.hidden = true;
  dialog.innerHTML = `
    <div class="ref-viewer-backdrop" data-ref-close></div>
    <div class="ref-viewer-panel" role="dialog" aria-modal="true" aria-labelledby="ref-viewer-title">
      <div class="ref-viewer-toolbar">
        <h3 id="ref-viewer-title" data-testid="ref-viewer-title"></h3>
        <button type="button" class="icon-btn" data-ref-close data-testid="ref-viewer-close" aria-label="Cerrar referencia">×</button>
      </div>
      <div class="ref-viewer-body">
        <div class="prose" data-testid="ref-viewer-extracto"></div>
        <p class="muted" data-testid="ref-viewer-nota" hidden></p>
        <p data-testid="ref-viewer-url" hidden></p>
      </div>
    </div>`;
  document.body.append(dialog);

  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-ref-close]')) closeRefViewer();
  });
  return dialog;
}

function onKeydown(event) {
  if (!refState) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeRefViewer();
  }
}

export function closeRefViewer() {
  if (!refState) {
    const existing = document.querySelector('[data-testid="ref-viewer"]');
    if (existing) existing.hidden = true;
    return;
  }
  const { dialog, opener, previousOverflow } = refState;
  dialog.hidden = true;
  document.body.style.overflow = previousOverflow;
  document.body.classList.remove('ref-viewer-open');
  document.removeEventListener('keydown', onKeydown);
  refState = null;
  if (opener && typeof opener.focus === 'function') opener.focus();
}

export function openRefViewer(fuente, opener) {
  if (!fuente) return;
  closeRefViewer();
  const dialog = ensureDialog();
  dialog.querySelector('[data-testid="ref-viewer-title"]').textContent = fuente.titulo || 'Referencia';

  const extracto = dialog.querySelector('[data-testid="ref-viewer-extracto"]');
  if (fuente.extracto) {
    extracto.innerHTML = renderMarkdown(fuente.extracto);
    extracto.hidden = false;
  } else {
    extracto.innerHTML = '<p class="muted">Esta fuente no tiene extracto.</p>';
    extracto.hidden = false;
  }

  const nota = dialog.querySelector('[data-testid="ref-viewer-nota"]');
  if (fuente.nota) {
    nota.hidden = false;
    nota.textContent = fuente.nota;
  } else {
    nota.hidden = true;
    nota.textContent = '';
  }

  const urlWrap = dialog.querySelector('[data-testid="ref-viewer-url"]');
  if (fuente.url) {
    urlWrap.hidden = false;
    urlWrap.innerHTML = `<a href="${escapeHtml(fuente.url)}" target="_blank" rel="noopener noreferrer">Abrir fuente original</a>`;
  } else {
    urlWrap.hidden = true;
    urlWrap.innerHTML = '';
  }

  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.body.classList.add('ref-viewer-open');
  dialog.hidden = false;
  refState = { dialog, opener: opener || null, previousOverflow };
  document.addEventListener('keydown', onKeydown);
  dialog.querySelector('[data-testid="ref-viewer-close"]').focus();
}

export function bindRefViewer(root, fuentes) {
  const { byId } = indexFuentes(fuentes);
  const list = Array.isArray(fuentes) ? fuentes : [];
  root.querySelectorAll('[data-ref-open]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const byIndex = Number.parseInt(button.dataset.fuenteIndex || '', 10);
      const fuente =
        byId.get(button.dataset.refOpen) ||
        (Number.isInteger(byIndex) ? list[byIndex] : null);
      openRefViewer(
        fuente || { titulo: button.dataset.refOpen, extracto: '', nota: 'No se encontró esta referencia en la entrega.' },
        button,
      );
    });
  });
}
