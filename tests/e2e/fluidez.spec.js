import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const demoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../public/demo');
const GITHUB_DELAY_MS = 2000;
const TOKEN = 'github_pat_test_fluidez';

function demoFile(path) {
  return readFileSync(join(demoRoot, path));
}

function contentTypeFor(path) {
  if (path.endsWith('.json')) return 'application/json; charset=utf-8';
  if (path.endsWith('.svg')) return 'image/svg+xml';
  if (path.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

async function installSlowGitHubMock(page) {
  const files = new Map();
  const puts = [];
  let shaSeq = 1;

  const seed = (path) => {
    if (files.has(path)) return files.get(path);
    try {
      const body = demoFile(path);
      const entry = { body, sha: `sha-${shaSeq++}`, contentType: contentTypeFor(path) };
      files.set(path, entry);
      return entry;
    } catch {
      return null;
    }
  };

  [
    'index.json',
    'temas/2026-01/tema.json',
    'temas/2026-01/semana-1.json',
    'temas/2026-01/semana-2.json',
    'temas/2026-01/semana-3.json',
    'temas/2026-01/semana-4.json',
    'temas/2025-12/tema.json',
    'temas/2025-12/semana-1.json',
    'feedback/2026-01/semana-1.json',
    'temas/2026-01/assets/mapa-mes.svg',
    'temas/2026-01/assets/brote-animado.svg',
    'temas/2026-01/assets/tarjeta-demo.png',
    'temas/2026-01/assets/tarjeta-demo.svg',
  ].forEach(seed);

  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    await new Promise((resolve) => setTimeout(resolve, GITHUB_DELAY_MS));

    const url = new URL(request.url());
    const marker = '/repos/CarlosAnguita/a-crecer-data/contents/';
    const idx = url.pathname.indexOf(marker);

    if (url.pathname === '/repos/CarlosAnguita/a-crecer-data') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ full_name: 'CarlosAnguita/a-crecer-data', private: true }),
      });
      return;
    }

    if (idx === -1) {
      await route.fulfill({ status: 404, body: JSON.stringify({ message: 'Not Found' }) });
      return;
    }

    const path = decodeURIComponent(url.pathname.slice(idx + marker.length));
    const accept = request.headers().accept || '';
    const wantsRaw = accept.includes('raw');

    if (request.method() === 'PUT') {
      const payload = request.postDataJSON();
      const decoded = Buffer.from(payload.content, 'base64');
      const sha = `sha-${shaSeq++}`;
      files.set(path, { body: decoded, sha, contentType: contentTypeFor(path) });
      puts.push({ path, at: Date.now(), body: decoded.toString('utf8') });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ content: { path, sha } }),
      });
      return;
    }

    const entry = files.get(path) || seed(path);
    if (!entry) {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Not Found' }),
      });
      return;
    }

    if (wantsRaw) {
      await route.fulfill({
        status: 200,
        contentType: entry.contentType,
        body: entry.body,
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        path,
        sha: entry.sha,
        encoding: 'base64',
        content: Buffer.from(entry.body).toString('base64'),
      }),
    });
  });

  return { puts, files };
}

test.describe('fluidez con GitHub lento', () => {
  test.setTimeout(180_000);

  test('los clics se aplican al instante, sin remontar visuales ni saltar el scroll', async ({ page }) => {
    const mock = await installSlowGitHubMock(page);

    await page.goto('./');
    await page.evaluate((token) => {
      localStorage.setItem('acrecer.token', token);
    }, TOKEN);

    await page.goto('./#/entrega/2026-01/1');
    await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true', { timeout: 90_000 });
    await expect(page.getByTestId('entrega')).toBeVisible();
    await expect(page.locator('[data-formato="svg"] svg')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-formato="mermaid"] svg')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-formato="animacion"] svg')).toBeVisible();
    await expect(page.locator('[data-formato="imagen"] img')).toBeVisible();

    const visualSnapshot = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[data-testid="block-visual"]')];
      window.__visualNodes = nodes;
      window.__visualMedia = nodes.map((node) => node.querySelector('.visual-target svg, .visual-target img'));
      return nodes.length;
    });
    expect(visualSnapshot).toBeGreaterThan(0);

    const interactions = await page.evaluate(() => {
      const measure = (fn) => {
        const start = performance.now();
        const result = fn();
        return { ...result, ms: performance.now() - start, scrollY: window.scrollY };
      };

      const quizButtons = document.querySelectorAll('[data-testid="quiz-option"]');
      quizButtons[1].scrollIntoView({ block: 'center' });
      const quizScroll = window.scrollY;
      const quiz1 = measure(() => {
        quizButtons[1].click();
        return { selected: quizButtons[1].classList.contains('selected') };
      });
      const quiz2 = measure(() => {
        quizButtons[5].click();
        return { selected: quizButtons[5].classList.contains('selected') };
      });

      const diagButtons = document.querySelectorAll('[data-testid="diag-scale"]');
      diagButtons[3].scrollIntoView({ block: 'center' });
      const diagScroll = window.scrollY;
      const diag = measure(() => {
        diagButtons[3].click();
        const active = document.querySelectorAll('[data-testid="diag-scale"]')[3];
        return { active: Boolean(active && active.classList.contains('active')) };
      });

      const check = document.querySelector('[data-testid="checklist-paso"]');
      check.scrollIntoView({ block: 'center' });
      const checkScroll = window.scrollY;
      const checklist = measure(() => {
        check.click();
        const input = document.querySelector('[data-testid="checklist-paso"]');
        return {
          checked: Boolean(input && input.checked),
          progress: document.querySelector('[data-testid="checklist-progreso"]')?.textContent || '',
        };
      });

      const complete = document.querySelector('[data-testid="marcar-completada"]');
      complete.scrollIntoView({ block: 'center' });
      const completeScroll = window.scrollY;
      const completada = measure(() => {
        complete.click();
        const button = document.querySelector('[data-testid="marcar-completada"]');
        return {
          pressed: button.getAttribute('aria-pressed'),
          text: button.textContent || '',
        };
      });

      return { quiz1, quiz2, diag, checklist, completada, quizScroll, diagScroll, checkScroll, completeScroll };
    });

    expect(interactions.quiz1.selected).toBeTruthy();
    expect(interactions.quiz1.ms).toBeLessThan(200);
    expect(Math.abs(interactions.quiz1.scrollY - interactions.quizScroll)).toBeLessThan(8);
    expect(interactions.quiz2.selected).toBeTruthy();
    expect(interactions.quiz2.ms).toBeLessThan(200);
    expect(interactions.diag.active).toBeTruthy();
    expect(interactions.diag.ms).toBeLessThan(200);
    expect(Math.abs(interactions.diag.scrollY - interactions.diagScroll)).toBeLessThan(8);
    expect(interactions.checklist.checked).toBeTruthy();
    expect(interactions.checklist.progress).toContain('1 / 3');
    expect(interactions.checklist.ms).toBeLessThan(200);
    expect(Math.abs(interactions.checklist.scrollY - interactions.checkScroll)).toBeLessThan(8);
    expect(interactions.completada.pressed).toBe('true');
    expect(interactions.completada.text).toContain('Entrega completada');
    expect(interactions.completada.ms).toBeLessThan(200);
    expect(Math.abs(interactions.completada.scrollY - interactions.completeScroll)).toBeLessThan(8);

    await expect(page.getByTestId('quiz-option').nth(1)).toHaveClass(/selected/, { timeout: 200 });
    await expect(page.getByTestId('diag-scale').nth(3)).toHaveClass(/active/, { timeout: 200 });
    await expect(page.getByTestId('checklist-paso').first()).toBeChecked();
    await expect(page.getByTestId('marcar-completada')).toHaveAttribute('aria-pressed', 'true');

    const scrollAfterClicks = await page.evaluate(() => window.scrollY);
    const afterClicks = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[data-testid="block-visual"]')];
      const media = nodes.map((node) => node.querySelector('.visual-target svg, .visual-target img'));
      return {
        sameBlocks: nodes.every((node, index) => node === window.__visualNodes[index]),
        sameMedia: media.every((node, index) => node === window.__visualMedia[index]),
        connected: window.__visualNodes.every((node) => node.isConnected),
      };
    });
    expect(afterClicks.sameBlocks).toBeTruthy();
    expect(afterClicks.sameMedia).toBeTruthy();
    expect(afterClicks.connected).toBeTruthy();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('acrecer.respuestas.2026-01.semana-1') || '{}'));
    expect(stored.completada).toBe(true);
    expect(stored.respuestas['quiz-marco'].seleccion.q1).toBe(1);
    expect(stored.respuestas['quiz-marco'].seleccion.q2).toBe(2);
    expect(stored.respuestas['diag-habito'].valores.d1).toBe(4);
    expect(stored.respuestas['reto-semana'].marcados.p1).toBe(true);

    expect(mock.puts.length).toBe(0);

    await expect(page.getByTestId('sync-indicator')).toHaveText('Guardando…');

    await expect.poll(() => mock.puts.length, { timeout: 20_000 }).toBeGreaterThan(0);
    expect(mock.puts.length).toBe(1);
    expect(mock.puts[0].path).toBe('respuestas/2026-01/semana-1.json');
    const uploaded = JSON.parse(mock.puts[0].body);
    expect(uploaded.completada).toBe(true);
    expect(uploaded.respuestas['quiz-marco'].seleccion.q1).toBe(1);
    expect(uploaded.respuestas['reto-semana'].marcados.p1).toBe(true);

    await expect(page.getByTestId('sync-indicator')).toHaveText('Sincronizado', { timeout: 15_000 });

    const afterSync = await page.evaluate((scrollY) => {
      const nodes = [...document.querySelectorAll('[data-testid="block-visual"]')];
      const media = nodes.map((node) => node.querySelector('.visual-target svg, .visual-target img'));
      return {
        sameBlocks: nodes.every((node, index) => node === window.__visualNodes[index]),
        sameMedia: media.every((node, index) => node === window.__visualMedia[index]),
        connected: window.__visualNodes.every((node) => node.isConnected),
        scrollDelta: Math.abs(window.scrollY - scrollY),
      };
    }, scrollAfterClicks);
    expect(afterSync.sameBlocks).toBeTruthy();
    expect(afterSync.sameMedia).toBeTruthy();
    expect(afterSync.connected).toBeTruthy();
    expect(afterSync.scrollDelta).toBeLessThan(8);
  });
});
