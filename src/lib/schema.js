import {
  ABIERTO_SUBTIPOS,
  BLOCK_TYPES,
  CALLOUT_VARIANTES,
  SCHEMA_VERSION,
  TIPOS_SEMANA,
  VISUAL_FORMATOS,
} from './constants.js';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function push(errors, path, message) {
  errors.push({ path, message });
}

function validateAutor(block, path, errors) {
  if (block.autor !== undefined && typeof block.autor !== 'string') {
    push(errors, `${path}.autor`, 'autor debe ser un string');
  }
}

function validateBlock(block, index, errors) {
  const path = `bloques[${index}]`;
  if (!isObject(block)) {
    push(errors, path, 'el bloque debe ser un objeto');
    return;
  }
  if (!isNonEmptyString(block.id)) push(errors, `${path}.id`, 'id obligatorio');
  if (!BLOCK_TYPES.includes(block.tipo)) {
    push(errors, `${path}.tipo`, `tipo de bloque no soportado: ${block.tipo}`);
    return;
  }
  validateAutor(block, path, errors);

  switch (block.tipo) {
    case 'texto':
      if (!isNonEmptyString(block.markdown)) {
        push(errors, `${path}.markdown`, 'markdown obligatorio');
      }
      break;
    case 'callout':
      if (!CALLOUT_VARIANTES.includes(block.variante)) {
        push(errors, `${path}.variante`, 'variante de callout no válida');
      }
      if (!isNonEmptyString(block.markdown)) {
        push(errors, `${path}.markdown`, 'markdown obligatorio');
      }
      break;
    case 'visual':
      if (!VISUAL_FORMATOS.includes(block.formato)) {
        push(errors, `${path}.formato`, 'formato visual no válido');
      }
      if (!isNonEmptyString(block.alt)) {
        push(errors, `${path}.alt`, 'alt obligatorio');
      }
      if (block.formato === 'mermaid') {
        if (!isNonEmptyString(block.codigo) && !isNonEmptyString(block.src)) {
          push(errors, path, 'mermaid requiere codigo o src');
        }
      } else if (!isNonEmptyString(block.src) && !isNonEmptyString(block.codigo)) {
        push(errors, path, 'el visual requiere src o codigo');
      }
      break;
    case 'quiz':
      if (!isNonEmptyString(block.titulo)) push(errors, `${path}.titulo`, 'titulo obligatorio');
      if (!Array.isArray(block.preguntas) || block.preguntas.length === 0) {
        push(errors, `${path}.preguntas`, 'preguntas debe ser un array no vacío');
        break;
      }
      block.preguntas.forEach((pregunta, pIndex) => {
        const pPath = `${path}.preguntas[${pIndex}]`;
        if (!isObject(pregunta)) {
          push(errors, pPath, 'pregunta inválida');
          return;
        }
        if (!isNonEmptyString(pregunta.id)) push(errors, `${pPath}.id`, 'id obligatorio');
        if (!isNonEmptyString(pregunta.enunciado)) {
          push(errors, `${pPath}.enunciado`, 'enunciado obligatorio');
        }
        if (!Array.isArray(pregunta.opciones) || pregunta.opciones.length < 2) {
          push(errors, `${pPath}.opciones`, 'se requieren al menos 2 opciones');
        }
        if (
          !Number.isInteger(pregunta.correcta) ||
          pregunta.correcta < 0 ||
          (Array.isArray(pregunta.opciones) && pregunta.correcta >= pregunta.opciones.length)
        ) {
          push(errors, `${pPath}.correcta`, 'índice de respuesta correcta no válido');
        }
        if (!isNonEmptyString(pregunta.explicacion)) {
          push(errors, `${pPath}.explicacion`, 'explicacion obligatoria');
        }
      });
      break;
    case 'diagnostico':
      if (!isNonEmptyString(block.titulo)) push(errors, `${path}.titulo`, 'titulo obligatorio');
      if (!isObject(block.escala)) {
        push(errors, `${path}.escala`, 'escala obligatoria');
      } else {
        if (!Number.isFinite(block.escala.min) || !Number.isFinite(block.escala.max)) {
          push(errors, `${path}.escala`, 'min y max deben ser numéricos');
        } else if (block.escala.min >= block.escala.max) {
          push(errors, `${path}.escala`, 'min debe ser menor que max');
        }
        if (!Array.isArray(block.escala.etiquetas) || block.escala.etiquetas.length === 0) {
          push(errors, `${path}.escala.etiquetas`, 'etiquetas obligatorias');
        }
      }
      if (!Array.isArray(block.items) || block.items.length === 0) {
        push(errors, `${path}.items`, 'items debe ser un array no vacío');
      } else {
        block.items.forEach((item, iIndex) => {
          const iPath = `${path}.items[${iIndex}]`;
          if (!isObject(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.texto)) {
            push(errors, iPath, 'item inválido');
          }
        });
      }
      if (!Array.isArray(block.rangos) || block.rangos.length === 0) {
        push(errors, `${path}.rangos`, 'rangos debe ser un array no vacío');
      } else {
        block.rangos.forEach((rango, rIndex) => {
          const rPath = `${path}.rangos[${rIndex}]`;
          if (
            !isObject(rango) ||
            !Number.isFinite(rango.min) ||
            !Number.isFinite(rango.max) ||
            !isNonEmptyString(rango.nivel) ||
            !isNonEmptyString(rango.resumen)
          ) {
            push(errors, rPath, 'rango inválido');
          }
        });
      }
      break;
    case 'abierto':
      if (!ABIERTO_SUBTIPOS.includes(block.subtipo)) {
        push(errors, `${path}.subtipo`, 'subtipo abierto no válido');
      }
      if (!isNonEmptyString(block.titulo)) push(errors, `${path}.titulo`, 'titulo obligatorio');
      if (!isNonEmptyString(block.consigna)) push(errors, `${path}.consigna`, 'consigna obligatoria');
      if (block.guia !== undefined && !Array.isArray(block.guia)) {
        push(errors, `${path}.guia`, 'guia debe ser un array');
      }
      if (block.puntos_clave !== undefined && !Array.isArray(block.puntos_clave)) {
        push(errors, `${path}.puntos_clave`, 'puntos_clave debe ser un array');
      }
      break;
    case 'checklist':
      if (!isNonEmptyString(block.titulo)) push(errors, `${path}.titulo`, 'titulo obligatorio');
      if (!Array.isArray(block.pasos) || block.pasos.length === 0) {
        push(errors, `${path}.pasos`, 'pasos debe ser un array no vacío');
      } else {
        block.pasos.forEach((paso, sIndex) => {
          const sPath = `${path}.pasos[${sIndex}]`;
          if (!isObject(paso) || !isNonEmptyString(paso.id) || !isNonEmptyString(paso.texto)) {
            push(errors, sPath, 'paso inválido');
          }
        });
      }
      break;
    default:
      break;
  }
}

export function validateEntrega(data) {
  const errors = [];
  if (!isObject(data)) {
    return { ok: false, errors: [{ path: '', message: 'la entrega debe ser un objeto' }] };
  }
  if (data.schema_version !== SCHEMA_VERSION) {
    push(errors, 'schema_version', `se esperaba schema_version ${SCHEMA_VERSION}`);
  }
  if (!isNonEmptyString(data.id)) push(errors, 'id', 'id obligatorio');
  if (!isNonEmptyString(data.mes) || !/^\d{4}-\d{2}$/.test(data.mes)) {
    push(errors, 'mes', 'mes debe tener formato YYYY-MM');
  }
  if (![1, 2, 3, 4].includes(data.semana)) {
    push(errors, 'semana', 'semana debe ser 1, 2, 3 o 4');
  } else if (data.tipo !== TIPOS_SEMANA[data.semana]) {
    push(errors, 'tipo', `el tipo de la semana ${data.semana} debe ser ${TIPOS_SEMANA[data.semana]}`);
  }
  if (!isNonEmptyString(data.titulo)) push(errors, 'titulo', 'titulo obligatorio');
  if (typeof data.subtitulo !== 'string') push(errors, 'subtitulo', 'subtitulo debe ser string');
  if (!isNonEmptyString(data.fecha_publicacion)) {
    push(errors, 'fecha_publicacion', 'fecha_publicacion obligatoria');
  }
  if (!Number.isFinite(data.tiempo_lectura_min) || data.tiempo_lectura_min <= 0) {
    push(errors, 'tiempo_lectura_min', 'tiempo_lectura_min debe ser un número positivo');
  }
  if (!Array.isArray(data.autores) || data.autores.length === 0) {
    push(errors, 'autores', 'autores debe ser un array no vacío');
  }
  if (!isNonEmptyString(data.resumen)) push(errors, 'resumen', 'resumen obligatorio');
  if (!Array.isArray(data.bloques) || data.bloques.length === 0) {
    push(errors, 'bloques', 'bloques debe ser un array no vacío');
  } else {
    const ids = new Set();
    data.bloques.forEach((block, index) => {
      validateBlock(block, index, errors);
      if (block && isNonEmptyString(block.id)) {
        if (ids.has(block.id)) push(errors, `bloques[${index}].id`, 'id de bloque duplicado');
        ids.add(block.id);
      }
    });
  }
  if (data.fuentes !== undefined) {
    if (!Array.isArray(data.fuentes)) {
      push(errors, 'fuentes', 'fuentes debe ser un array');
    } else {
      data.fuentes.forEach((fuente, index) => {
        if (!isObject(fuente) || !isNonEmptyString(fuente.titulo)) {
          push(errors, `fuentes[${index}]`, 'cada fuente necesita titulo');
          return;
        }
        if (fuente.id !== undefined && !isNonEmptyString(fuente.id)) {
          push(errors, `fuentes[${index}].id`, 'id debe ser un string no vacío');
        }
        if (fuente.extracto !== undefined && typeof fuente.extracto !== 'string') {
          push(errors, `fuentes[${index}].extracto`, 'extracto debe ser un string');
        }
      });
    }
  }
  return { ok: errors.length === 0, errors };
}

export function validateIndex(data) {
  const errors = [];
  if (!isObject(data)) {
    return { ok: false, errors: [{ path: '', message: 'index.json debe ser un objeto' }] };
  }
  if (data.schema_version !== SCHEMA_VERSION) {
    push(errors, 'schema_version', `se esperaba schema_version ${SCHEMA_VERSION}`);
  }
  if (!Array.isArray(data.temas)) {
    push(errors, 'temas', 'temas debe ser un array');
    return { ok: false, errors };
  }
  data.temas.forEach((tema, index) => {
    const path = `temas[${index}]`;
    if (!isObject(tema)) {
      push(errors, path, 'tema inválido');
      return;
    }
    if (!isNonEmptyString(tema.id) || !/^\d{4}-\d{2}$/.test(tema.id)) {
      push(errors, `${path}.id`, 'id debe tener formato YYYY-MM');
    }
    if (!isNonEmptyString(tema.titulo)) push(errors, `${path}.titulo`, 'titulo obligatorio');
    if (!isNonEmptyString(tema.bloque)) push(errors, `${path}.bloque`, 'bloque obligatorio');
    if (!Array.isArray(tema.semanas)) {
      push(errors, `${path}.semanas`, 'semanas debe ser un array');
    }
  });
  return { ok: errors.length === 0, errors };
}

export function validateTema(data) {
  const errors = [];
  if (!isObject(data)) {
    return { ok: false, errors: [{ path: '', message: 'tema.json debe ser un objeto' }] };
  }
  if (!isNonEmptyString(data.id) || !/^\d{4}-\d{2}$/.test(data.id)) {
    push(errors, 'id', 'id debe tener formato YYYY-MM');
  }
  if (!isNonEmptyString(data.titulo)) push(errors, 'titulo', 'titulo obligatorio');
  if (!isNonEmptyString(data.bloque)) push(errors, 'bloque', 'bloque obligatorio');
  if (!isNonEmptyString(data.objetivo)) push(errors, 'objetivo', 'objetivo obligatorio');
  if (!isNonEmptyString(data.estado)) push(errors, 'estado', 'estado obligatorio');
  if (!Array.isArray(data.semanas)) push(errors, 'semanas', 'semanas debe ser un array');
  return { ok: errors.length === 0, errors };
}

export function validateRespuestas(data) {
  const errors = [];
  if (!isObject(data)) {
    return { ok: false, errors: [{ path: '', message: 'respuestas debe ser un objeto' }] };
  }
  if (!isNonEmptyString(data.entrega_id)) push(errors, 'entrega_id', 'entrega_id obligatorio');
  if (!isObject(data.respuestas)) push(errors, 'respuestas', 'respuestas debe ser un objeto');
  return { ok: errors.length === 0, errors };
}

export function formatSchemaErrors(result) {
  if (!result || result.ok) return '';
  return result.errors.map((error) => `${error.path || 'raíz'}: ${error.message}`).join('\n');
}
