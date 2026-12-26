# A crecer

PWA de formación personal en español (`es-ES`). Cada mes el equipo de bots publica **un tema profundo** dividido en cuatro entregas semanales (domingos):

1. Semana 1 — Marco y propósito (`marco`)
2. Semana 2 — Aplicación práctica (`practica`)
3. Semana 3 — Profundización y herramientas (`profundizacion`)
4. Semana 4 — Síntesis y cierre (`sintesis`)

La app se publica en GitHub Pages: [https://carlosanguita.github.io/a-crecer/](https://carlosanguita.github.io/a-crecer/).

## Privacidad

Este repositorio es **público**. Contiene solo el código de la app y una entrega de **demostración / plantilla**.

Los datos reales (entregas, assets de Grafín, respuestas y feedback) viven en el repositorio privado `CarlosAnguita/a-crecer-data`. El navegador los lee y escribe con un token fine-grained que se pega en **Ajustes** y se guarda únicamente en `localStorage`.

Nunca subas tokens ni datos personales a este repo.

## Arquitectura

- HTML/CSS/JS modular con Vite (`base: '/a-crecer/'`).
- Enrutado por hash (`#/`, `#/entrega/YYYY-MM/N`, `#/ajustes`) para funcionar en GitHub Pages sin reescrituras.
- Sin token: **modo Demo**, con una plantilla que ejercita los 7 tipos de bloque.
- Con token: GitHub Contents API sobre `a-crecer-data`. Los assets privados se piden autenticados y se muestran como Blob URL o SVG sanitizado.
- Offline-first: respuestas y caché en `localStorage`. Cada clic actualiza la interfaz al instante y persiste en local; la subida a GitHub va en segundo plano, agrupada con un debounce de ~1,8 s, y se fusiona por `actualizado_en` bloque a bloque. El `sha` del archivo remoto se lee siempre sin caché (`cache: 'no-store'`, `Accept: application/vnd.github+json`) y, si GitHub responde 409/422, se reintenta con un GET fresco. Las peticiones a `api.github.com` solo envían cabeceras aceptadas por CORS (`Authorization`, `Accept`, `Content-Type`, `X-GitHub-Api-Version`).
- PWA: `manifest.webmanifest`, iconos SVG/PNG y `sw.js` con caché offline-first. Las llamadas a `api.github.com` no se cachean en el Service Worker.

### Contrato de datos (`schema_version: 1`)

En `CarlosAnguita/a-crecer-data`:

- `index.json`
- `temas/YYYY-MM/tema.json`
- `temas/YYYY-MM/semana-N.json`
- `respuestas/YYYY-MM/semana-N.json`
- `feedback/YYYY-MM/semana-N.json`

Bloques soportados: `texto`, `callout`, `visual`, `quiz`, `diagnostico`, `abierto`, `checklist`.

En una entrega, **Marcar entrega como completada** funciona como interruptor: un segundo toque la desmarca. Los bloques `visual` se ajustan al ancho disponible y se pueden abrir a pantalla completa para leerlos con zoom. Las citas `[ref:id]` y el botón **Ver extracto** abren un visor interno con el extracto de la fuente.

## Token mínimo

Fine-grained token de GitHub con **Contents: Read and write** solo sobre `a-crecer-data`.

## Desarrollo

```bash
npm install
npm run icons
npm run dev
```

La app de desarrollo queda en `http://localhost:5173/a-crecer/`.

## Tests

```bash
npm test
npx playwright install chrome
npm run test:e2e
```

Los tests unitarios cubren esquema, fusión por `actualizado_en`, el marcado reversible de una entrega, puntuaciones de quiz/diagnóstico, desbloqueo de `puntos_clave`, la cola de sincronización con debounce, el `sha` fresco al sincronizar y que las llamadas a `api.github.com` no envíen cabeceras rechazadas por CORS. Los E2E recorren desktop y móvil, incluido el lightbox de visuales y la fluidez de los clics aunque GitHub responda con retraso.

## Despliegue

El workflow `.github/workflows/deploy.yml` construye `dist/` y lo publica en GitHub Pages al hacer push a `main`. En el repositorio, Pages debe usar **GitHub Actions** como fuente.
