import { loadMermaidSource, loadVisualAsset } from '../lib/assets.js';
import { escapeHtml, renderMarkdown, sanitizeSvg } from '../lib/markdown.js';
import { renderMermaid } from '../lib/mermaid-render.js';
import { canRevealPuntosClave, hasPuntosClave } from '../lib/puntos-clave.js';
import { scoreChecklist, scoreDiagnostico, scoreQuiz } from '../lib/scoring.js';

function autorTag(autor) {
  if (!autor) return '';
  return `<span class="autor-tag">${escapeHtml(autor)}</span>`;
}

function blockTitle(block, fallback) {
  const title = block.titulo || fallback;
  if (!title) return '';
  return `<div class="block-head"><h3>${escapeHtml(title)}</h3>${autorTag(block.autor)}</div>`;
}

function feedbackHtml(comentarios) {
  if (!comentarios || comentarios.length === 0) return '';
  return comentarios
    .map(
      (item) => `
      <aside class="feedback" data-testid="feedback-${escapeHtml(item.bloque_id)}">
        <h4>Feedback de ${escapeHtml(item.autor || 'el equipo')}</h4>
        <div class="prose">${renderMarkdown(item.markdown || '')}</div>
        <p class="muted">${escapeHtml(item.fecha || '')}</p>
      </aside>`,
    )
    .join('');
}

function renderTexto(block, fuentes) {
  return `
    <article class="block" data-block-id="${escapeHtml(block.id)}" data-testid="block-texto" data-tipo="texto">
      ${block.titulo || block.autor ? blockTitle(block, '') : autorTag(block.autor)}
      <div class="prose">${renderMarkdown(block.markdown, { fuentes })}</div>
    </article>`;
}

function renderCallout(block, fuentes) {
  return `
    <article class="block callout callout-${escapeHtml(block.variante)}" data-block-id="${escapeHtml(block.id)}" data-testid="block-callout" data-tipo="callout">
      ${blockTitle(block, block.variante)}
      <div class="prose">${renderMarkdown(block.markdown, { fuentes })}</div>
    </article>`;
}

function renderVisualShell(block) {
  return `
    <article class="block visual" data-block-id="${escapeHtml(block.id)}" data-testid="block-visual" data-tipo="visual" data-formato="${escapeHtml(block.formato)}">
      ${block.autor ? `<div class="block-head"><h3>Visual</h3>${autorTag(block.autor)}</div>` : ''}
      <figure>
        <div class="visual-frame">
          <button type="button" class="visual-ampliar" data-visual-ampliar="${escapeHtml(block.id)}" data-testid="visual-ampliar" aria-label="Ampliar visual">Ampliar</button>
          <div class="visual-target" data-visual-target="${escapeHtml(block.id)}" data-testid="visual-target">Cargando visual…</div>
        </div>
        ${block.pie ? `<figcaption>${escapeHtml(block.pie)}</figcaption>` : ''}
      </figure>
    </article>`;
}

function renderQuiz(block, respuesta) {
  const seleccion = (respuesta && respuesta.seleccion) || {};
  const revisado = Boolean(respuesta && respuesta.revisado);
  const score = scoreQuiz(block.preguntas, seleccion);
  const preguntas = block.preguntas
    .map((pregunta) => {
      const elegida = seleccion[pregunta.id];
      const opciones = pregunta.opciones
        .map((opcion, index) => {
          const selected = elegida === index;
          let extra = selected ? ' selected' : '';
          if (revisado && index === pregunta.correcta) extra += ' correct';
          if (revisado && selected && index !== pregunta.correcta) extra += ' wrong';
          return `<button type="button" class="quiz-option${extra}" data-quiz="${escapeHtml(block.id)}" data-pregunta="${escapeHtml(pregunta.id)}" data-opcion="${index}" data-testid="quiz-option">${escapeHtml(opcion)}</button>`;
        })
        .join('');
      const explain =
        revisado && Number.isInteger(elegida)
          ? `<div class="quiz-explain">${renderMarkdown(pregunta.explicacion)}</div>`
          : '';
      return `<section class="quiz-pregunta"><p><strong>${escapeHtml(pregunta.enunciado)}</strong></p>${opciones}${explain}</section>`;
    })
    .join('');

  const resultado = revisado
    ? `<div class="result-card" data-testid="quiz-score">Puntuación: ${score.correctas} / ${score.total} (${score.porcentaje}%)</div>`
    : '';

  return `
    <article class="block" data-block-id="${escapeHtml(block.id)}" data-testid="block-quiz" data-tipo="quiz">
      ${blockTitle(block, 'Quiz')}
      ${preguntas}
      <div class="meta-row">
        <button type="button" class="btn btn-primary" data-quiz-revisar="${escapeHtml(block.id)}" data-testid="quiz-revisar">Corregir</button>
        <button type="button" class="btn" data-quiz-reintentar="${escapeHtml(block.id)}" data-testid="quiz-reintentar">Reintentar</button>
      </div>
      ${resultado}
    </article>`;
}

function renderDiagnostico(block, respuesta) {
  const valores = (respuesta && respuesta.valores) || {};
  const score = scoreDiagnostico(block, valores);
  const min = block.escala.min;
  const max = block.escala.max;
  const items = block.items
    .map((item) => {
      const buttons = [];
      for (let value = min; value <= max; value += 1) {
        const active = Number(valores[item.id]) === value ? ' active' : '';
        buttons.push(
          `<button type="button" class="scale-btn${active}" data-diag="${escapeHtml(block.id)}" data-item="${escapeHtml(item.id)}" data-valor="${value}" data-testid="diag-scale">${value}</button>`,
        );
      }
      return `<div class="scale-row"><p>${escapeHtml(item.texto)}</p><div class="scale-options">${buttons.join('')}</div></div>`;
    })
    .join('');

  const etiquetas = (block.escala.etiquetas || [])
    .map((etiqueta, index) => `${min + index}: ${etiqueta}`)
    .join(' · ');

  const resultado =
    score.completo && score.rango
      ? `<div class="result-card" data-testid="diag-result"><strong>${escapeHtml(score.rango.nivel)}</strong><p>Puntuación: ${score.puntuacion}</p><p>${escapeHtml(score.rango.resumen)}</p></div>`
      : `<p class="muted">Responde todos los ítems para ver el resultado.</p>`;

  return `
    <article class="block" data-block-id="${escapeHtml(block.id)}" data-testid="block-diagnostico" data-tipo="diagnostico">
      ${blockTitle(block, 'Diagnóstico')}
      <p class="scale-legend">${escapeHtml(etiquetas)}</p>
      ${items}
      ${resultado}
    </article>`;
}

function renderAbierto(block, respuesta) {
  const texto = (respuesta && respuesta.texto) || '';
  const unlocked = canRevealPuntosClave(block, respuesta);
  const guia = (block.guia || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  let puntos = '';
  if (hasPuntosClave(block)) {
    if (!unlocked) {
      puntos = `<div class="puntos-clave locked" data-testid="puntos-clave-locked"><strong>Puntos clave bloqueados</strong><p>Guarda una respuesta no vacía para desbloquear la autoevaluación.</p></div>`;
    } else {
      const list = block.puntos_clave.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
      puntos = `
        <details class="puntos-clave" data-testid="puntos-clave">
          <summary>Ver puntos clave para autoevaluarte</summary>
          <ul>${list}</ul>
        </details>`;
    }
  }

  return `
    <article class="block" data-block-id="${escapeHtml(block.id)}" data-testid="block-abierto" data-tipo="abierto">
      ${blockTitle(block, 'Pregunta abierta')}
      <p>${escapeHtml(block.consigna)}</p>
      ${guia ? `<ul class="guia">${guia}</ul>` : ''}
      <textarea data-abierto="${escapeHtml(block.id)}" data-testid="abierto-texto" placeholder="${escapeHtml(block.placeholder || 'Escribe tu respuesta…')}">${escapeHtml(texto)}</textarea>
      <div class="meta-row">
        <button type="button" class="btn btn-primary" data-abierto-guardar="${escapeHtml(block.id)}" data-testid="abierto-guardar">Guardar</button>
        <span class="muted" data-autosave="${escapeHtml(block.id)}">Autoguardado local activo</span>
      </div>
      ${puntos}
    </article>`;
}

function renderChecklist(block, respuesta) {
  const marcados = (respuesta && respuesta.marcados) || {};
  const notas = (respuesta && respuesta.notas) || '';
  const score = scoreChecklist(block.pasos, marcados);
  const pasos = block.pasos
    .map((paso) => {
      const checked = marcados[paso.id] ? 'checked' : '';
      return `<label class="check-item"><input type="checkbox" data-check="${escapeHtml(block.id)}" data-paso="${escapeHtml(paso.id)}" data-testid="checklist-paso" ${checked} /> <span>${escapeHtml(paso.texto)}</span></label>`;
    })
    .join('');
  const notasField = block.permitir_notas
    ? `<label>Notas<textarea data-check-notas="${escapeHtml(block.id)}" data-testid="checklist-notas">${escapeHtml(notas)}</textarea></label>`
    : '';

  return `
    <article class="block" data-block-id="${escapeHtml(block.id)}" data-testid="block-checklist" data-tipo="checklist">
      ${blockTitle(block, 'Checklist')}
      ${block.descripcion ? `<p>${escapeHtml(block.descripcion)}</p>` : ''}
      <div class="progress" aria-hidden="true"><span style="width:${score.porcentaje}%"></span></div>
      <p class="muted" data-testid="checklist-progreso">${score.completados} / ${score.total} · ${score.porcentaje}%</p>
      ${pasos}
      ${notasField}
    </article>`;
}

export function renderBlock(block, respuesta, feedback, fuentes) {
  const mapa = (feedback && feedback.comentarios) || [];
  let html = '';
  switch (block.tipo) {
    case 'texto':
      html = renderTexto(block, fuentes);
      break;
    case 'callout':
      html = renderCallout(block, fuentes);
      break;
    case 'visual':
      html = renderVisualShell(block);
      break;
    case 'quiz':
      html = renderQuiz(block, respuesta);
      break;
    case 'diagnostico':
      html = renderDiagnostico(block, respuesta);
      break;
    case 'abierto':
      html = renderAbierto(block, respuesta);
      break;
    case 'checklist':
      html = renderChecklist(block, respuesta);
      break;
    default:
      html = `<article class="block"><p>Bloque no soportado: ${escapeHtml(block.tipo)}</p></article>`;
  }
  const comments = mapa.filter((item) => item.bloque_id === block.id);
  return html.replace('</article>', `${feedbackHtml(comments)}</article>`);
}

export function renderBlocks(bloques, respuestas, feedback, fuentes) {
  return bloques
    .map((block) => renderBlock(block, respuestas && respuestas[block.id], feedback, fuentes))
    .join('');
}

function mediaTag(formato, url, alt) {
  if (formato === 'animacion' && /\.(mp4|webm)$/i.test(url)) {
    return `<video autoplay loop muted playsinline controls src="${escapeHtml(url)}" aria-label="${escapeHtml(alt)}"></video>`;
  }
  return `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" />`;
}

export async function hydrateVisuals(root, { entrega, token, demo }) {
  const visuals = entrega.bloques.filter((block) => block.tipo === 'visual');
  for (const block of visuals) {
    const target = root.querySelector(`[data-visual-target="${block.id}"]`);
    if (!target) continue;
    try {
      if (block.formato === 'mermaid') {
        const codigo = await loadMermaidSource({
          mes: entrega.mes,
          src: block.src,
          codigo: block.codigo,
          token,
          demo,
        });
        target.classList.add('mermaid-box');
        target.setAttribute('data-mermaid-source', codigo);
        target.setAttribute('role', 'img');
        target.setAttribute('aria-label', block.alt);
        await renderMermaid(target, codigo);
        continue;
      }

      if (block.codigo && (block.formato === 'svg' || block.formato === 'animacion')) {
        target.innerHTML = sanitizeSvg(block.codigo);
        continue;
      }

      const asset = await loadVisualAsset({
        mes: entrega.mes,
        src: block.src,
        formato: block.formato,
        token,
        demo,
      });
      if (asset.kind === 'svg') target.innerHTML = asset.svg;
      else if (asset.kind === 'url') target.innerHTML = mediaTag(block.formato, asset.url, block.alt);
      else target.textContent = block.alt;
    } catch (error) {
      target.innerHTML = `<p class="error-inline">${escapeHtml(error.message || 'No se pudo cargar el visual')}</p>`;
    }
  }
}
