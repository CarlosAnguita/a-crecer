import { expect, test } from '@playwright/test';

function collectConsoleErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.waitForSelector('[data-testid="home"], [data-testid="entrega"], [data-testid="ajustes"]');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
});

test('carga inicio, demo y cambia de tema sin errores de consola', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('./');
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('demo-badge')).toBeVisible();
  await expect(page.getByTestId('tema-activo')).toContainText('Plantilla');

  const html = page.locator('html');
  const before = await html.getAttribute('data-theme');
  await page.getByTestId('theme-toggle').click();
  await expect(html).not.toHaveAttribute('data-theme', before || '');
  await page.getByTestId('theme-toggle').click();
  await expect(html).toHaveAttribute('data-theme', before || 'light');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('la entrega demo ejercita los 7 bloques, puntos clave y completado', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('./#/entrega/2026-01/1');
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('entrega')).toBeVisible();
  await expect(page.getByTestId('block-texto')).toBeVisible();
  await expect(page.getByTestId('block-callout').first()).toBeVisible();
  await expect(page.getByTestId('block-visual').first()).toBeVisible();
  await expect(page.getByTestId('block-quiz')).toBeVisible();
  await expect(page.getByTestId('block-diagnostico')).toBeVisible();
  await expect(page.getByTestId('block-abierto')).toBeVisible();
  await expect(page.getByTestId('block-checklist')).toBeVisible();
  await expect(page.getByTestId('fuentes')).toBeVisible();
  await expect(page.getByTestId('feedback-abierto-feynman')).toBeVisible();

  await expect(page.locator('[data-formato="mermaid"] svg')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-formato="animacion"] svg')).toBeVisible();
  await expect(page.locator('[data-formato="svg"] svg')).toBeVisible();

  await page.getByTestId('quiz-option').nth(1).scrollIntoViewIfNeeded();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.getByTestId('quiz-option').nth(1).click();
  await expect(page.getByTestId('quiz-option').nth(1)).toHaveClass(/selected/);
  const scrollAfter = await page.evaluate(() => window.scrollY);
  expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThan(160);
  await page.getByTestId('quiz-option').nth(5).click();
  await expect(page.getByTestId('quiz-option').nth(5)).toHaveClass(/selected/);
  await page.getByTestId('quiz-revisar').click();
  await expect(page.getByTestId('quiz-score')).toContainText('Puntuación');
  await page.getByTestId('quiz-reintentar').click();
  await expect(page.getByTestId('quiz-score')).toHaveCount(0);

  const scales = page.getByTestId('diag-scale');
  await scales.nth(3).click();
  await expect(page.getByTestId('diag-scale').nth(3)).toHaveClass(/active/);
  await scales.nth(7).click();
  await expect(page.getByTestId('diag-scale').nth(7)).toHaveClass(/active/);
  await scales.nth(11).click();
  await expect(page.getByTestId('diag-scale').nth(11)).toHaveClass(/active/);
  await expect(page.getByTestId('diag-result')).toBeVisible();

  await expect(page.getByTestId('puntos-clave-locked')).toBeVisible();
  await expect(page.getByTestId('puntos-clave')).toHaveCount(0);
  await page.getByTestId('abierto-guardar').click();
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('puntos-clave-locked')).toBeVisible();
  await page.getByTestId('abierto-texto').fill('Las cuatro semanas evitan el atracón y fijan un propósito antes de practicar.');
  await page.getByTestId('abierto-guardar').click();
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('puntos-clave')).toBeVisible();
  await page.getByTestId('puntos-clave').locator('summary').click();
  await expect(page.getByTestId('puntos-clave')).toContainText('El mes tiene un solo tema profundo.');

  await page.getByTestId('checklist-paso').first().check();
  await expect(page.getByTestId('checklist-progreso')).toContainText('1 / 3');

  await page.getByTestId('marcar-completada').click();
  await expect(page.getByTestId('marcar-completada')).toContainText('Entrega completada');

  await page.goto('./');
  await expect(page.getByTestId('tema-activo')).toContainText('1 de 4 semanas completadas');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('ajustes, filtro por bloque y manifest válido', async ({ page, request }) => {
  await page.goto('./#/ajustes');
  await expect(page.getByTestId('ajustes')).toBeVisible();
  await expect(page.getByTestId('probar-conexion')).toBeVisible();
  await expect(page.getByTestId('sincronizar-ahora')).toBeVisible();
  await expect(page.getByTestId('exportar-copia')).toBeVisible();

  await page.goto('./');
  await page.getByTestId('filtro-bloque').filter({ hasText: 'Hábitos' }).click();
  await expect(page.locator('.tema-list')).toContainText('hábitos de lectura');
  await expect(page.locator('.tema-list')).not.toContainText('estudiar un tema');

  const manifestResponse = await request.get('./manifest.webmanifest');
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = await manifestResponse.json();
  expect(manifest.name).toBe('A crecer');
  expect(manifest.short_name).toBeTruthy();
  expect(manifest.start_url).toBe('/a-crecer/');
  expect(manifest.scope).toBe('/a-crecer/');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  expect(manifest.lang).toBe('es-ES');

  const sw = await request.get('./sw.js');
  expect(sw.ok()).toBeTruthy();
  const icon = await request.get('./icons/icon-192.png');
  expect(icon.ok()).toBeTruthy();
});
