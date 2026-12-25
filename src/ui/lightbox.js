const ZOOM_MODES = ['fit', '100', '150', '200'];

let lightboxState = null;

function mediaElements(container) {
  return [...container.querySelectorAll('svg, img, video')];
}

function naturalSize(el) {
  if (el.tagName === 'IMG') {
    return {
      width: el.naturalWidth || Number(el.getAttribute('width')) || 800,
      height: el.naturalHeight || Number(el.getAttribute('height')) || 600,
    };
  }
  if (el.tagName === 'VIDEO') {
    return {
      width: el.videoWidth || Number(el.getAttribute('width')) || 800,
      height: el.videoHeight || Number(el.getAttribute('height')) || 450,
    };
  }
  const viewBox = el.viewBox && el.viewBox.baseVal;
  if (viewBox && viewBox.width) {
    return { width: viewBox.width, height: viewBox.height || viewBox.width };
  }
  const rect = el.getBoundingClientRect();
  return {
    width: Number(el.getAttribute('width')) || rect.width || 800,
    height: Number(el.getAttribute('height')) || rect.height || 600,
  };
}

function stageInnerSize(stage) {
  if (!stage) return { width: 800, height: 600 };
  const styles = getComputedStyle(stage);
  const padX = (Number.parseFloat(styles.paddingLeft) || 0) + (Number.parseFloat(styles.paddingRight) || 0);
  const padY = (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
  return {
    width: Math.max(120, stage.clientWidth - padX - 2),
    height: Math.max(120, stage.clientHeight - padY - 2),
  };
}

function fittedWidth(content, el) {
  const stage = content.parentElement;
  const inner = stageInnerSize(stage);
  const natural = naturalSize(el);
  const scale = Math.min(inner.width / natural.width, inner.height / natural.height);
  return Math.max(1, Math.round(natural.width * scale));
}

function setMediaWidth(el, width) {
  el.style.width = `${Math.max(1, Math.round(width))}px`;
  el.style.height = 'auto';
  el.style.maxWidth = 'none';
  el.style.maxHeight = 'none';
}

function applyZoom(content, mode) {
  const nextMode = ZOOM_MODES.includes(mode) ? mode : 'fit';
  content.dataset.zoom = nextMode;
  content.classList.toggle('is-fit', nextMode === 'fit');
  content.classList.toggle('is-zoomed', nextMode !== 'fit');

  mediaElements(content).forEach((el) => {
    el.style.maxWidth = '';
    el.style.maxHeight = '';
    el.style.width = '';
    el.style.height = '';
    const fitWidth = fittedWidth(content, el);
    if (nextMode === 'fit') {
      setMediaWidth(el, fitWidth);
      return;
    }
    const natural = naturalSize(el);
    const base = Math.max(natural.width, fitWidth);
    const scale = Number(nextMode) / 100;
    setMediaWidth(el, base * scale);
  });

  const toolbar = lightboxState && lightboxState.dialog.querySelector('.visual-lightbox-toolbar');
  toolbar?.querySelectorAll('[data-zoom]').forEach((button) => {
    const active = button.dataset.zoom === nextMode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function focusableNodes(dialog) {
  return [...dialog.querySelectorAll('button, [href], video, [tabindex]:not([tabindex="-1"])')].filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  );
}

function onKeydown(event) {
  if (!lightboxState) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeVisualLightbox();
    return;
  }
  if (event.key !== 'Tab') return;
  const nodes = focusableNodes(lightboxState.dialog);
  if (nodes.length === 0) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function ensureDialog() {
  let dialog = document.querySelector('[data-testid="visual-lightbox"]');
  if (dialog) return dialog;

  dialog = document.createElement('div');
  dialog.className = 'visual-lightbox';
  dialog.dataset.testid = 'visual-lightbox';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', 'Visual ampliado');
  dialog.hidden = true;
  dialog.innerHTML = `
    <div class="visual-lightbox-backdrop" data-lightbox-dismiss="true"></div>
    <div class="visual-lightbox-panel">
      <div class="visual-lightbox-toolbar">
        <div class="visual-lightbox-zooms" role="group" aria-label="Zoom del visual">
          <button type="button" class="btn" data-zoom="fit" data-testid="visual-lightbox-zoom-fit" aria-pressed="true">Ajustar</button>
          <button type="button" class="btn" data-zoom="100" data-testid="visual-lightbox-zoom-100" aria-pressed="false">100%</button>
          <button type="button" class="btn" data-zoom="150" data-testid="visual-lightbox-zoom-150" aria-pressed="false">150%</button>
          <button type="button" class="btn" data-zoom="200" data-testid="visual-lightbox-zoom-200" aria-pressed="false">200%</button>
        </div>
        <button type="button" class="icon-btn visual-lightbox-close" data-testid="visual-lightbox-close" aria-label="Cerrar visual ampliado">×</button>
      </div>
      <div class="visual-lightbox-stage" data-testid="visual-lightbox-stage">
        <div class="visual-lightbox-content is-fit" data-testid="visual-lightbox-content"></div>
      </div>
    </div>`;
  document.body.append(dialog);

  dialog.querySelector('.visual-lightbox-close').addEventListener('click', () => closeVisualLightbox());
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-lightbox-dismiss="true"]')) closeVisualLightbox();
  });
  dialog.querySelectorAll('[data-zoom]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!lightboxState) return;
      applyZoom(lightboxState.content, button.dataset.zoom);
    });
  });
  return dialog;
}

export function isVisualLightboxOpen() {
  return Boolean(lightboxState);
}

export function closeVisualLightbox() {
  if (!lightboxState) return;
  const { dialog, opener, previousOverflow } = lightboxState;
  lightboxState = null;
  dialog.hidden = true;
  dialog.querySelector('.visual-lightbox-content').innerHTML = '';
  document.body.classList.remove('lightbox-open');
  document.body.style.overflow = previousOverflow;
  document.removeEventListener('keydown', onKeydown);
  if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
    opener.focus();
  }
}

function uniquifyCloneIds(root) {
  const nodes = [...(root.id ? [root] : []), ...root.querySelectorAll('[id]')];
  const oldIds = [...new Set(nodes.map((node) => node.getAttribute('id')).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  if (oldIds.length === 0) return;
  const suffix = `-lightbox`;
  const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rewrite = (value) => {
    let next = String(value ?? '');
    oldIds.forEach((oldId) => {
      const pattern = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(oldId)}(?![A-Za-z0-9_-])`, 'g');
      next = next.replace(pattern, `${oldId}${suffix}`);
    });
    return next;
  };

  root.querySelectorAll('style').forEach((style) => {
    style.textContent = rewrite(style.textContent || '');
  });
  [root, ...root.querySelectorAll('*')].forEach((node) => {
    [...node.attributes].forEach((attr) => {
      if (attr.name === 'id' || !attr.value) return;
      if (oldIds.some((oldId) => attr.value.includes(oldId))) {
        node.setAttribute(attr.name, rewrite(attr.value));
      }
    });
  });
  nodes.forEach((node) => {
    const oldId = node.getAttribute('id');
    if (oldId) node.setAttribute('id', `${oldId}${suffix}`);
  });
}

function waitForImages(container) {
  const images = [...container.querySelectorAll('img')];
  return Promise.all(
    images.map((img) => {
      if (img.complete && img.naturalWidth) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    }),
  );
}

export async function openVisualLightbox({ source, opener, label }) {
  if (!source) return;
  const media = source.querySelector('svg, img, video');
  if (!media) return;

  closeVisualLightbox();

  const dialog = ensureDialog();
  const content = dialog.querySelector('.visual-lightbox-content');
  const clone = source.cloneNode(true);
  uniquifyCloneIds(clone);
  clone.querySelectorAll('video').forEach((video) => {
    video.controls = true;
    video.muted = true;
    video.setAttribute('playsinline', '');
  });
  content.innerHTML = '';
  [...clone.childNodes].forEach((node) => content.append(node));

  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.body.classList.add('lightbox-open');
  dialog.hidden = false;
  dialog.setAttribute('aria-label', label || 'Visual ampliado');

  lightboxState = { dialog, content, opener: opener || source, previousOverflow };
  await waitForImages(content);
  if (!lightboxState || lightboxState.content !== content) return;
  applyZoom(content, 'fit');
  document.addEventListener('keydown', onKeydown);
  dialog.querySelector('.visual-lightbox-close').focus();
}

export function prepareVisualInteractions(root) {
  root.querySelectorAll('.block.visual').forEach((article) => {
    const target = article.querySelector('.visual-target');
    if (!target || target.querySelector('.error-inline')) return;
    if (!target.querySelector('svg, img, video')) return;

    article.classList.add('visual-ready');
    const nativeVideo = target.querySelector('video');
    if (nativeVideo) {
      article.classList.add('visual-has-video');
      target.classList.remove('is-zoomable');
      target.removeAttribute('role');
      target.removeAttribute('tabindex');
      return;
    }

    target.classList.add('is-zoomable');
    target.setAttribute('role', 'button');
    target.setAttribute('tabindex', '0');
    const alt = article.querySelector('img, svg')?.getAttribute('aria-label')
      || article.querySelector('img')?.getAttribute('alt')
      || 'visual';
    target.setAttribute('aria-label', `Ampliar ${alt}`);
  });
}

export function bindVisualLightbox(root) {
  root.querySelectorAll('.block.visual.visual-ready').forEach((article) => {
    const target = article.querySelector('.visual-target');
    const ampliar = article.querySelector('[data-visual-ampliar]');
    const label = target?.getAttribute('aria-label') || 'Visual ampliado';
    const open = (opener) => openVisualLightbox({ source: target, opener, label });

    ampliar?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      open(ampliar);
    });

    if (!target || !target.classList.contains('is-zoomable')) return;

    target.addEventListener('click', (event) => {
      if (event.target.closest('video')) return;
      open(target);
    });
    target.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open(target);
      }
    });
  });
}
