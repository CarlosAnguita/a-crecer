import './styles.css';
import { TIPO_LABELS, SEMANA_LABELS } from './lib/constants.js';
import {
  activeTemaId,
  bloquesDisponibles,
  isDemoMode,
  loadEntrega,
  loadFeedback,
  loadIndex,
  loadRespuestas,
  loadTema,
} from './lib/data.js';
import { escapeHtml } from './lib/markdown.js';
import { markCompletada, touchRespuesta } from './lib/merge.js';
import { rerenderMermaidBlocks } from './lib/mermaid-render.js';
import { overallProgress, temaProgress } from './lib/progress.js';
import { isNonEmptyAnswer } from './lib/puntos-clave.js';
import {
  clearToken,
  exportLocalBackup,
  getSyncState,
  getToken,
  importLocalBackup,
  loadLocalRespuestas,
  onSyncStateChange,
  saveLocalRespuestas,
  setToken,
} from './lib/storage.js';
import {
  bindSyncFlushOnHide,
  flushRespuestaSync,
  onRespuestasSynced,
  saveAndSync,
  syncAllRespuestas,
} from './lib/sync.js';
import { currentTheme, initTheme, toggleTheme } from './lib/theme.js';
import { testConnection } from './lib/github.js';
import { hydrateVisuals, renderBlock, renderBlocks } from './ui/blocks.js';
import { bindVisualLightbox, closeVisualLightbox, prepareVisualInteractions } from './ui/lightbox.js';
import { bindRefViewer, closeRefViewer } from './ui/refs.js';

const app = document.querySelector('#app');
const autosaveTimers = new Map();

function parseRoute() {
  const hash = (location.hash || '#/').replace(/^#/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts[0] === 'ajustes') return { name: 'ajustes' };
  if (parts[0] === 'tema' && parts[1]) return { name: 'tema', mes: parts[1] };
  if (parts[0] === 'entrega' && parts[1] && parts[2]) {
    return { name: 'entrega', mes: parts[1], semana: Number(parts[2]) };
  }
  return { name: 'inicio' };
}

function navigate(path) {
  location.hash = path;
}

function demoBanner(demo) {
  if (!demo && !isDemoMode()) return '';
  return `<div class="demo-banner" data-testid="demo-badge"><strong>Modo Demo / plantilla.</strong> Esta entrega de ejemplo sirve para previsualizar la app. Configura el token en Ajustes para leer el repositorio privado <code>a-crecer-data</code>.</div>`;
}

function shell(content, route) {
  const theme = currentTheme();
  return `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="#/" data-testid="brand">
          <span class="brand-mark">Ac</span>
          <span>
            <h1>A crecer</h1>
            <small>Formación mensual en cuatro entregas</small>
          </span>
        </a>
        <div class="top-actions">
          <nav class="desktop-nav">
            <a class="btn btn-ghost" href="#/">Inicio</a>
            <a class="btn btn-ghost" href="#/ajustes">Ajustes</a>
          </nav>
          <span class="sync-pill" data-testid="sync-indicator" hidden></span>
          <button type="button" class="icon-btn" data-action="theme" data-testid="theme-toggle" aria-label="Cambiar tema claro u oscuro">${theme === 'dark' ? '☀' : '☾'}</button>
        </div>
      </header>
      <main class="layout" id="contenido">${content}</main>
      <nav class="bottom-nav" aria-label="Principal">
        <a class="nav-btn ${route.name === 'inicio' || route.name === 'tema' || route.name === 'entrega' ? 'active' : ''}" href="#/">Inicio</a>
        <a class="nav-btn ${route.name === 'entrega' ? 'active' : ''}" href="#/">Entrega</a>
        <a class="nav-btn ${route.name === 'ajustes' ? 'active' : ''}" href="#/ajustes">Ajustes</a>
      </nav>
    </div>`;
}

function weekHref(mes, semana, publicada) {
  if (!publicada) return `<div class="week-link" aria-disabled="true"><strong>Semana ${semana}</strong><span>Aún no publicada</span></div>`;
  return `<a class="week-link" href="#/entrega/${mes}/${semana}"><strong>Semana ${semana}</strong><span>${TIPO_LABELS[{ 1: 'marco', 2: 'practica', 3: 'profundizacion', 4: 'sintesis' }[semana]]}</span></a>`;
}

async function renderHome(filter = '') {
  const { data: index, demo } = await loadIndex();
  const temas = index.temas || [];
  const activoId = activeTemaId(index);
  const activo = temas.find((tema) => tema.id === activoId) || temas[0];
  const temaDetalle = activo ? (await loadTema(activo.id)).data : null;
  const progress = activo ? temaProgress(activo) : null;
  const general = overallProgress(temas);
  const bloques = bloquesDisponibles(index);
  lastHomeTemas = temas;
  const filtrados = filter ? temas.filter((tema) => tema.bloque === filter) : temas;

  const weeks = progress
    ? progress.semanas
        .map((item) => {
          const link = weekHref(activo.id, item.semana, item.publicada);
          return item.completada ? link.replace('week-link', 'week-link done') : link;
        })
        .join('')
    : '';

  const chips = ['', ...bloques]
    .map((bloque) => {
      const label = bloque || 'Todos';
      const active = filter === bloque ? ' active' : '';
      return `<button type="button" class="chip${active}" data-filter="${escapeHtml(bloque)}" data-testid="filtro-bloque">${escapeHtml(label)}</button>`;
    })
    .join('');

  const archivo = temaListHtml(filtrados);

  return `
    ${demoBanner(demo)}
    <section data-testid="home">
      <p class="kicker">Inicio</p>
      <h2 class="page-title">Tu mes de formación</h2>
      <p class="lede">Un tema profundo al mes, publicado en cuatro entregas los domingos.</p>
      <div class="grid-2">
        <article class="card" data-testid="tema-activo">
          <div class="kicker">${escapeHtml((temaDetalle && temaDetalle.bloque) || (activo && activo.bloque) || '')}</div>
          <h3>${escapeHtml((temaDetalle && temaDetalle.titulo) || (activo && activo.titulo) || 'Sin tema activo')}</h3>
          <p>${escapeHtml((temaDetalle && temaDetalle.objetivo) || '')}</p>
          <div class="progress"><span style="width:${progress ? progress.porcentaje : 0}%"></span></div>
          <p class="muted">${progress ? `${progress.completadas} de ${progress.publicadas} semanas completadas` : ''}</p>
          <div class="week-grid">${weeks}</div>
        </article>
        <aside class="card">
          <h3>Progreso general</h3>
          <p class="page-title" style="font-size:2rem">${general.porcentaje}%</p>
          <p class="muted">${general.completadas} ${general.completadas === 1 ? 'entrega completada' : 'entregas completadas'} de ${general.publicadas} publicadas · ${general.temas} temas</p>
          <div class="progress"><span style="width:${general.porcentaje}%"></span></div>
        </aside>
      </div>
      <h3>Archivo de temas</h3>
      <div class="filters">${chips}</div>
      <div class="tema-list">${archivo}</div>
    </section>`;
}

async function renderTema(mes) {
  const { data: tema, demo } = await loadTema(mes);
  const progress = temaProgress({ ...tema, semanas: tema.semanas });
  const weeks = progress.semanas
    .map((item) => weekHref(mes, item.semana, item.publicada || (tema.semanas || []).includes(item.semana)))
    .join('');
  return `
    ${demoBanner(demo)}
    <p class="kicker">${escapeHtml(tema.bloque)}</p>
    <h2 class="page-title">${escapeHtml(tema.titulo)}</h2>
    <p class="lede">${escapeHtml(tema.objetivo)}</p>
    <article class="card">
      <p class="muted">Estado: ${escapeHtml(tema.estado)}</p>
      <div class="week-grid">${weeks}</div>
    </article>`;
}

function temaItemHtml(tema) {
  const p = temaProgress(tema);
  return `<a class="card tema-item" href="#/tema/${escapeHtml(tema.id)}" data-bloque="${escapeHtml(tema.bloque || '')}">
        <div>
          <div class="kicker">${escapeHtml(tema.bloque)}</div>
          <strong>${escapeHtml(tema.titulo)}</strong>
          <div class="muted">${escapeHtml(tema.id)} · ${p.completadas}/${p.publicadas} semanas completadas</div>
        </div>
        <span>${p.porcentaje}%</span>
      </a>`;
}

function temaListHtml(temas) {
  if (!temas || temas.length === 0) return '<p class="muted">No hay temas en este bloque.</p>';
  return temas.map((tema) => temaItemHtml(tema)).join('');
}

function fuentesHtml(fuentes) {
  if (!fuentes || fuentes.length === 0) return '';
  const items = fuentes
    .map((fuente, index) => {
      const title = fuente.url
        ? `<a href="${escapeHtml(fuente.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(fuente.titulo)}</a>`
        : escapeHtml(fuente.titulo);
      const extractoBtn = fuente.extracto
        ? ` <button type="button" class="btn btn-ghost ref-extracto-btn" data-ref-open="${escapeHtml(fuente.id || '')}" data-fuente-index="${index}" data-testid="ver-extracto">Ver extracto</button>`
        : '';
      return `<li>${title}${fuente.nota ? ` — ${escapeHtml(fuente.nota)}` : ''}${extractoBtn}</li>`;
    })
    .join('');
  return `<section class="card fuentes" data-testid="fuentes"><h3>Fuentes</h3><ul>${items}</ul></section>`;
}

async function renderEntrega(mes, semana) {
  const { data: entrega, demo } = await loadEntrega(mes, semana);
  const feedback = (await loadFeedback(mes, semana)).data;
  const respuestasDoc = await loadRespuestas(mes, semana, entrega.id);
  currentEntregaView = { mes, semana, entrega, demo, feedback, fuentes: entrega.fuentes || [] };
  const prev = semana > 1 ? `#/entrega/${mes}/${semana - 1}` : '';
  const next = semana < 4 ? `#/entrega/${mes}/${semana + 1}` : '';

  return {
    entrega,
    demo,
    feedback,
    html: `
      ${demoBanner(demo)}
      <article data-testid="entrega">
        <header class="entrega-header">
          <p class="kicker">${escapeHtml(mes)} · ${escapeHtml(SEMANA_LABELS[semana] || '')}</p>
          <h2 class="page-title">${escapeHtml(entrega.titulo)}</h2>
          <p class="lede">${escapeHtml(entrega.subtitulo)}</p>
          <div class="meta-row">
            <span class="pill">${escapeHtml(TIPO_LABELS[entrega.tipo] || entrega.tipo)}</span>
            <span class="pill">${escapeHtml(String(entrega.tiempo_lectura_min))} min de lectura</span>
            <span class="pill">${escapeHtml((entrega.autores || []).join(' · '))}</span>
          </div>
          <p>${escapeHtml(entrega.resumen)}</p>
        </header>
        <div data-testid="bloques">${renderBlocks(entrega.bloques, respuestasDoc.respuestas, feedback, entrega.fuentes)}</div>
        ${fuentesHtml(entrega.fuentes)}
        <div class="meta-row">
          <button type="button" class="btn btn-primary${respuestasDoc.completada ? ' is-completada' : ''}" data-action="completar" data-testid="marcar-completada" aria-pressed="${respuestasDoc.completada ? 'true' : 'false'}">
            ${respuestasDoc.completada ? 'Entrega completada · Pulsar para desmarcar' : 'Marcar entrega como completada'}
          </button>
        </div>
        <nav class="nav-weeks">
          ${prev ? `<a class="btn" href="${prev}">Semana anterior</a>` : '<span></span>'}
          ${next ? `<a class="btn" href="${next}">Semana siguiente</a>` : '<span></span>'}
        </nav>
      </article>`,
  };
}

function renderAjustes() {
  const token = getToken();
  const sync = getSyncState();
  return `
    <section data-testid="ajustes">
      <p class="kicker">Ajustes</p>
      <h2 class="page-title">Conexión y copias</h2>
      <article class="card settings-form">
        <h3>Token fine-grained de GitHub</h3>
        <p class="help">Crea un token en GitHub → Settings → Developer settings → Fine-grained tokens. Permisos mínimos: <strong>Contents: Read and write</strong> solo sobre el repositorio privado <code>CarlosAnguita/a-crecer-data</code>. El token se guarda únicamente en <code>localStorage</code> de este navegador.</p>
        <label>Token
          <input type="password" id="token-input" data-testid="token-input" autocomplete="off" placeholder="${token ? 'Token guardado (escribe uno nuevo para sustituirlo)' : 'github_pat_…'}" />
        </label>
        <div class="meta-row">
          <button type="button" class="btn btn-primary" data-action="save-token" data-testid="guardar-token">Guardar token</button>
          <button type="button" class="btn" data-action="test-token" data-testid="probar-conexion">Probar conexión</button>
          <button type="button" class="btn btn-danger" data-action="clear-token">Quitar token</button>
        </div>
        <p id="token-status" class="help">${token ? 'Hay un token configurado en este dispositivo.' : 'Sin token: la app funciona en modo Demo.'}</p>
      </article>
      <article class="card settings-form">
        <h3>Sincronización</h3>
        <p data-testid="sync-estado"><strong>Estado:</strong> ${escapeHtml(sync.estado)} — ${escapeHtml(sync.mensaje || '')}</p>
        <p class="muted">Última sync: ${escapeHtml(sync.ultima_sync || 'nunca')}</p>
        <button type="button" class="btn btn-primary" data-action="sync-now" data-testid="sincronizar-ahora">Sincronizar ahora</button>
      </article>
      <article class="card settings-form">
        <h3>Copia local</h3>
        <p class="help">Exporta o importa respuestas, progreso y caché. El token no se incluye en la copia.</p>
        <button type="button" class="btn" data-action="export" data-testid="exportar-copia">Exportar copia JSON</button>
        <label>Importar copia
          <input type="file" id="import-file" accept="application/json" data-testid="importar-copia" />
        </label>
      </article>
    </section>`;
}

let lastRouteKey = '';
let paintChain = Promise.resolve();
let currentEntregaView = null;
let lastHomeTemas = [];

function routeKey(route) {
  return JSON.stringify(route);
}

function captureDrafts() {
  const drafts = { abiertos: {}, notas: {} };
  app.querySelectorAll('textarea[data-abierto]').forEach((el) => {
    drafts.abiertos[el.dataset.abierto] = el.value;
  });
  app.querySelectorAll('textarea[data-check-notas]').forEach((el) => {
    drafts.notas[el.dataset.checkNotas] = el.value;
  });
  return drafts;
}

function restoreDrafts(drafts) {
  if (!drafts) return;
  Object.entries(drafts.abiertos).forEach(([id, value]) => {
    const el = app.querySelector(`textarea[data-abierto="${id}"]`);
    if (el && value && el.value !== value) el.value = value;
  });
  Object.entries(drafts.notas).forEach(([id, value]) => {
    const el = app.querySelector(`textarea[data-check-notas="${id}"]`);
    if (el && value && el.value !== value) el.value = value;
  });
}

function paint(options = {}) {
  const run = paintChain.then(() => paintNow(options));
  paintChain = run.catch(() => {});
  return run;
}

async function paintNow({ preserveScroll = false } = {}) {
  closeVisualLightbox();
  closeRefViewer();
  autosaveTimers.forEach((timer) => clearTimeout(timer));
  autosaveTimers.clear();
  app.dataset.ready = 'false';
  const drafts = preserveScroll ? captureDrafts() : null;
  const route = parseRoute();
  const sameRoute = preserveScroll && lastRouteKey === routeKey(route);
  const y = sameRoute ? window.scrollY : 0;
  if (!sameRoute) {
    app.innerHTML = shell('<p>Cargando…</p>', route);
  }
  try {
    if (route.name === 'inicio') {
      currentEntregaView = null;
      const filter = sessionStorage.getItem('acrecer.filter') || '';
      app.innerHTML = shell(await renderHome(filter), route);
    } else if (route.name === 'tema') {
      currentEntregaView = null;
      app.innerHTML = shell(await renderTema(route.mes), route);
    } else if (route.name === 'entrega') {
      const view = await renderEntrega(route.mes, route.semana);
      app.innerHTML = shell(view.html, route);
      await hydrateVisuals(app, { entrega: view.entrega, token: getToken(), demo: view.demo });
      prepareVisualInteractions(app);
      bindVisualLightbox(app);
      bindRefViewer(app, view.entrega.fuentes);
      bindEntrega(route, view.entrega);
    } else if (route.name === 'ajustes') {
      currentEntregaView = null;
      app.innerHTML = shell(renderAjustes(), route);
      bindAjustes();
    } else {
      currentEntregaView = null;
    }
  } catch (error) {
    app.innerHTML = shell(`<div class="card error-box" data-testid="error"><h2>No se pudo cargar</h2><p>${escapeHtml(error.message)}</p></div>`, route);
  }
  bindChrome();
  restoreDrafts(drafts);
  lastRouteKey = routeKey(route);
  window.scrollTo(0, y);
  updateSyncIndicator();
  app.dataset.ready = 'true';
}

function syncIndicatorLabel(sync = getSyncState()) {
  if (!getToken()) return '';
  if (sync.estado === 'guardando' || sync.estado === 'pendiente') return 'Guardando…';
  if (sync.estado === 'offline' || sync.estado === 'error') return 'Pendiente offline';
  if (sync.estado === 'ok') return 'Sincronizado';
  return '';
}

function updateSyncIndicator(sync = getSyncState()) {
  const pill = app.querySelector('[data-testid="sync-indicator"]');
  if (!pill) return;
  const label = syncIndicatorLabel(sync);
  pill.hidden = !label;
  pill.textContent = label;
  pill.dataset.estado = sync.estado || '';
  const ajustesEstado = app.querySelector('[data-testid="sync-estado"]');
  if (ajustesEstado) {
    ajustesEstado.innerHTML = `<strong>Estado:</strong> ${escapeHtml(sync.estado)} — ${escapeHtml(sync.mensaje || '')}`;
  }
}

function replaceInteractiveBlock(bloqueId) {
  if (!currentEntregaView) return;
  const block = (currentEntregaView.entrega.bloques || []).find((item) => item.id === bloqueId);
  if (!block || block.tipo === 'visual' || block.tipo === 'texto' || block.tipo === 'callout') return;
  const article = app.querySelector(`[data-block-id="${bloqueId}"]`);
  if (!article) return;
  const drafts = captureDrafts();
  const doc = loadLocalRespuestas(
    currentEntregaView.mes,
    currentEntregaView.semana,
    currentEntregaView.entrega.id,
  );
  const wrap = document.createElement('div');
  wrap.innerHTML = renderBlock(
    block,
    doc.respuestas[block.id],
    currentEntregaView.feedback,
    currentEntregaView.fuentes,
  ).trim();
  const next = wrap.firstElementChild;
  if (!next) return;
  article.replaceWith(next);
  restoreDrafts(drafts);
  bindEntregaBlock(next, currentEntregaView);
}

function updateCompletarButton(doc) {
  const completar = app.querySelector('[data-action="completar"]');
  if (!completar || !doc) return;
  completar.classList.toggle('is-completada', Boolean(doc.completada));
  completar.setAttribute('aria-pressed', doc.completada ? 'true' : 'false');
  completar.textContent = doc.completada
    ? 'Entrega completada · Pulsar para desmarcar'
    : 'Marcar entrega como completada';
}

function applyQuizSelection(button) {
  const pregunta = button.closest('.quiz-pregunta');
  if (!pregunta) return;
  pregunta.querySelectorAll('.quiz-option').forEach((option) => option.classList.remove('selected'));
  button.classList.add('selected');
}

function refreshEntregaFromLocal({ preserveFocus = true } = {}) {
  if (!currentEntregaView) return;
  const route = parseRoute();
  if (route.name !== 'entrega') return;
  if (route.mes !== currentEntregaView.mes || route.semana !== currentEntregaView.semana) return;
  const active = preserveFocus ? document.activeElement : null;
  const activeBlockId = active && active.closest ? active.closest('[data-block-id]')?.dataset.blockId : '';
  const doc = loadLocalRespuestas(
    currentEntregaView.mes,
    currentEntregaView.semana,
    currentEntregaView.entrega.id,
  );
  (currentEntregaView.entrega.bloques || []).forEach((block) => {
    if (block.tipo === 'visual' || block.tipo === 'texto' || block.tipo === 'callout') return;
    if (preserveFocus && activeBlockId && block.id === activeBlockId) return;
    replaceInteractiveBlock(block.id);
  });
  updateCompletarButton(doc);
}

function persistAndRefresh(mes, semana, entrega, mutator) {
  const current = loadLocalRespuestas(mes, semana, entrega.id);
  const next = mutator(current);
  saveLocalRespuestas(mes, semana, next);
  saveAndSync(mes, semana, next);
  return next;
}

function bindEntrega(route, entrega) {
  currentEntregaView = {
    ...(currentEntregaView || {}),
    mes: route.mes,
    semana: route.semana,
    entrega,
  };
  bindEntregaBlock(app, { mes: route.mes, semana: route.semana, entrega });
}

function bindEntregaBlock(root, view) {
  const { mes, semana, entrega } = view;

  root.querySelectorAll('[data-quiz]').forEach((button) => {
    button.addEventListener('click', () => {
      const bloqueId = button.dataset.quiz;
      const wasReviewed = Boolean(
        (loadLocalRespuestas(mes, semana, entrega.id).respuestas[bloqueId] || {}).revisado,
      );
      persistAndRefresh(mes, semana, entrega, (doc) => {
        const prev = (doc.respuestas[bloqueId] && doc.respuestas[bloqueId].seleccion) || {};
        return touchRespuesta(doc, bloqueId, {
          tipo: 'quiz',
          seleccion: { ...prev, [button.dataset.pregunta]: Number(button.dataset.opcion) },
          revisado: false,
        });
      });
      if (wasReviewed) replaceInteractiveBlock(bloqueId);
      else applyQuizSelection(button);
    });
  });

  root.querySelectorAll('[data-quiz-revisar]').forEach((button) => {
    button.addEventListener('click', () => {
      persistAndRefresh(mes, semana, entrega, (doc) => {
        const bloqueId = button.dataset.quizRevisar;
        const prev = doc.respuestas[bloqueId] || { seleccion: {} };
        return touchRespuesta(doc, bloqueId, { ...prev, tipo: 'quiz', revisado: true });
      });
      replaceInteractiveBlock(button.dataset.quizRevisar);
    });
  });

  root.querySelectorAll('[data-quiz-reintentar]').forEach((button) => {
    button.addEventListener('click', () => {
      persistAndRefresh(mes, semana, entrega, (doc) =>
        touchRespuesta(doc, button.dataset.quizReintentar, {
          tipo: 'quiz',
          seleccion: {},
          revisado: false,
        }),
      );
      replaceInteractiveBlock(button.dataset.quizReintentar);
    });
  });

  root.querySelectorAll('[data-diag]').forEach((button) => {
    button.addEventListener('click', () => {
      persistAndRefresh(mes, semana, entrega, (doc) => {
        const bloqueId = button.dataset.diag;
        const prev = (doc.respuestas[bloqueId] && doc.respuestas[bloqueId].valores) || {};
        return touchRespuesta(doc, bloqueId, {
          tipo: 'diagnostico',
          valores: { ...prev, [button.dataset.item]: Number(button.dataset.valor) },
        });
      });
      replaceInteractiveBlock(button.dataset.diag);
    });
  });

  root.querySelectorAll('[data-abierto]').forEach((textarea) => {
    textarea.addEventListener('input', () => {
      const bloqueId = textarea.dataset.abierto;
      clearTimeout(autosaveTimers.get(bloqueId));
      autosaveTimers.set(
        bloqueId,
        setTimeout(() => {
          const current = app.querySelector(`[data-abierto="${bloqueId}"]`);
          if (!current) return;
          persistAndRefresh(mes, semana, entrega, (doc) => {
            const prev = doc.respuestas[bloqueId] || {};
            return touchRespuesta(doc, bloqueId, {
              tipo: 'abierto',
              texto: current.value,
              guardada: Boolean(prev.guardada) && isNonEmptyAnswer(current.value),
            });
          });
          const label = app.querySelector(`[data-autosave="${bloqueId}"]`);
          if (label) label.textContent = 'Borrador autoguardado';
        }, 350),
      );
    });
  });

  root.querySelectorAll('[data-abierto-guardar]').forEach((button) => {
    button.addEventListener('click', () => {
      const bloqueId = button.dataset.abiertoGuardar;
      clearTimeout(autosaveTimers.get(bloqueId));
      autosaveTimers.delete(bloqueId);
      const textarea = app.querySelector(`[data-abierto="${bloqueId}"]`);
      const texto = textarea ? textarea.value : '';
      persistAndRefresh(mes, semana, entrega, (doc) =>
        touchRespuesta(doc, bloqueId, {
          tipo: 'abierto',
          texto,
          guardada: isNonEmptyAnswer(texto),
        }),
      );
      replaceInteractiveBlock(bloqueId);
    });
  });

  root.querySelectorAll('[data-check]').forEach((input) => {
    input.addEventListener('change', () => {
      persistAndRefresh(mes, semana, entrega, (doc) => {
        const bloqueId = input.dataset.check;
        const prev = (doc.respuestas[bloqueId] && doc.respuestas[bloqueId].marcados) || {};
        const notas = (doc.respuestas[bloqueId] && doc.respuestas[bloqueId].notas) || '';
        return touchRespuesta(doc, bloqueId, {
          tipo: 'checklist',
          marcados: { ...prev, [input.dataset.paso]: input.checked },
          notas,
        });
      });
      replaceInteractiveBlock(input.dataset.check);
    });
  });

  root.querySelectorAll('[data-check-notas]').forEach((textarea) => {
    textarea.addEventListener('change', () => {
      persistAndRefresh(mes, semana, entrega, (doc) => {
        const bloqueId = textarea.dataset.checkNotas;
        const prev = doc.respuestas[bloqueId] || {};
        return touchRespuesta(doc, bloqueId, {
          tipo: 'checklist',
          marcados: prev.marcados || {},
          notas: textarea.value,
        });
      });
    });
  });

  const completar = root.querySelector('[data-action="completar"]');
  if (completar) {
    completar.addEventListener('click', () => {
      const current = loadLocalRespuestas(mes, semana, entrega.id);
      const next = markCompletada(current, !current.completada);
      next.entrega_id = entrega.id;
      saveAndSync(mes, semana, next);
      updateCompletarButton(next);
    });
  }
}

function bindAjustes() {
  const status = app.querySelector('#token-status');
  const saveBtn = app.querySelector('[data-action="save-token"]');
  const testBtn = app.querySelector('[data-action="test-token"]');
  const clearBtn = app.querySelector('[data-action="clear-token"]');
  const syncBtn = app.querySelector('[data-action="sync-now"]');
  const exportBtn = app.querySelector('[data-action="export"]');
  const importInput = app.querySelector('#import-file');

  saveBtn?.addEventListener('click', () => {
    const value = app.querySelector('#token-input').value;
    setToken(value);
    status.textContent = getToken() ? 'Token guardado en este dispositivo.' : 'No se guardó ningún token.';
  });

  testBtn?.addEventListener('click', async () => {
    const typed = app.querySelector('#token-input').value.trim();
    const token = typed || getToken();
    if (!token) {
      status.textContent = 'Pega un token antes de probar la conexión.';
      return;
    }
    status.textContent = 'Probando conexión…';
    try {
      const result = await testConnection(token);
      status.textContent = `Conexión correcta con ${result.nombre}${result.tieneIndex ? ' · index.json encontrado' : ' · index.json aún no existe'}.`;
    } catch (error) {
      status.textContent = `No se pudo conectar: ${error.message}`;
    }
  });

  clearBtn?.addEventListener('click', () => {
    clearToken();
    status.textContent = 'Token eliminado. La app vuelve al modo Demo.';
  });

  syncBtn?.addEventListener('click', async () => {
    syncBtn.disabled = true;
    try {
      await flushRespuestaSync();
      await syncAllRespuestas();
      updateSyncIndicator();
      const ultima = app.querySelector('[data-testid="ajustes"] .muted');
      if (ultima) ultima.textContent = `Última sync: ${getSyncState().ultima_sync || 'nunca'}`;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      syncBtn.disabled = false;
    }
  });

  exportBtn?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(exportLocalBackup(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `a-crecer-copia-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  });

  importInput?.addEventListener('change', async () => {
    const file = importInput.files && importInput.files[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      importLocalBackup(payload);
      await paint({ preserveScroll: true });
    } catch (error) {
      status.textContent = error.message;
    }
  });
}

function applyHomeFilter(filter) {
  app.querySelectorAll('[data-filter]').forEach((chip) => {
    chip.classList.toggle('active', (chip.dataset.filter || '') === filter);
  });
  const list = app.querySelector('.tema-list');
  if (!list) return;
  const filtrados = filter ? lastHomeTemas.filter((tema) => tema.bloque === filter) : lastHomeTemas;
  list.innerHTML = temaListHtml(filtrados);
}

function bindChrome() {
  app.querySelector('[data-action="theme"]')?.addEventListener('click', async () => {
    toggleTheme();
    const button = app.querySelector('[data-action="theme"]');
    if (button) button.textContent = currentTheme() === 'dark' ? '☀' : '☾';
    await rerenderMermaidBlocks(app);
  });
  app.querySelectorAll('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter || '';
      sessionStorage.setItem('acrecer.filter', filter);
      applyHomeFilter(filter);
    });
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const swUrl = `${import.meta.env.BASE_URL}sw.js`;
  navigator.serviceWorker.register(swUrl).then((registration) => {
    const showUpdate = () => {
      if (document.querySelector('[data-testid="update-banner"]')) return;
      const banner = document.createElement('div');
      banner.className = 'update-banner';
      banner.dataset.testid = 'update-banner';
      banner.innerHTML = `<span>Hay una nueva versión de A crecer.</span><button type="button" class="btn btn-primary">Actualizar</button>`;
      banner.querySelector('button').addEventListener('click', () => {
        registration.waiting?.postMessage('SKIP_WAITING');
        window.location.reload();
      });
      document.body.prepend(banner);
    };

    if (registration.waiting) showUpdate();
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
      });
    });
  }).catch((error) => {
    console.warn('No se pudo registrar el service worker', error);
  });

  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

initTheme();
onSyncStateChange((sync) => updateSyncIndicator(sync));
onRespuestasSynced(({ mes, semana }) => {
  if (!currentEntregaView) return;
  if (currentEntregaView.mes !== mes || currentEntregaView.semana !== semana) return;
  refreshEntregaFromLocal({ preserveFocus: true });
});
window.addEventListener('hashchange', () => {
  paint();
});
window.addEventListener('online', () => {
  if (getToken()) syncAllRespuestas().catch(() => {});
});
bindSyncFlushOnHide();
registerServiceWorker();
paint();
