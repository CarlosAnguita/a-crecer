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
- Offline-first: respuestas y caché en `localStorage`. Al guardar, si hay red y token, se fusiona con el remoto por `actualizado_en` bloque a bloque.
- PWA: `manifest.webmanifest`, iconos SVG/PNG y `sw.js` con caché offline-first. Las llamadas a `api.github.com` no se cachean en el Service Worker.

### Contrato de datos (`schema_version: 1`)

En `CarlosAnguita/a-crecer-data`:

- `index.json`
- `temas/YYYY-MM/tema.json`
- `temas/YYYY-MM/semana-N.json`
- `respuestas/YYYY-MM/semana-N.json`
- `feedback/YYYY-MM/semana-N.json`

Bloques soportados: `texto`, `callout`, `visual`, `quiz`, `diagnostico`, `abierto`, `checklist`.

En una entrega, **Marcar entrega como completada** funciona como interruptor: un segundo toque la desmarca. Los bloques `visual` se ajustan al ancho disponible y se pueden abrir a pantalla completa para leerlos con zoom.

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

Los tests unitarios cubren esquema, fusión por `actualizado_en`, el marcado reversible de una entrega, puntuaciones de quiz/diagnóstico y desbloqueo de `puntos_clave`. Los E2E recorren desktop y móvil, incluido el lightbox de visuales.

## Despliegue

El workflow `.github/workflows/deploy.yml` construye `dist/` y lo publica en GitHub Pages al hacer push a `main`. En el repositorio, Pages debe usar **GitHub Actions** como fuente.
