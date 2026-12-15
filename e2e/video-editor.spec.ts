import { test, expect } from '@playwright/test';

test.describe('Video Editor', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    // Navigate to video editor
    await page.click('button:has-text("Editar video")');
    await expect(page.locator('text=Editor de Videos')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1000);
  });

  test('should show video editor interface', async ({ page }) => {
    await expect(page.locator('text=Editor de Videos')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#ev-monitor')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Selección' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Pistas')).toBeVisible({ timeout: 10000 });
  });

  test('should have sidebar with clips', async ({ page }) => {
    await expect(page.locator('text=Sin medios todavía.')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Vídeo', exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('aside', { hasText: 'Sin medios todavía.' }).getByRole('button', { name: 'Audio', exact: true })).toBeVisible({ timeout: 10000 });
  });

  test('should have timeline controls', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Reproducir' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Ir al inicio' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Retroceder 1 s' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Avanzar 1 s' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Ir al final' })).toBeVisible({ timeout: 10000 });
  });

  test('should have export button', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Exportar' })).toBeVisible({ timeout: 10000 });
  });

  test('should show zoom controls for timeline', async ({ page }) => {
    const zoom = page.getByRole('slider', { name: 'Zoom del timeline' });
    await expect(zoom).toBeVisible({ timeout: 10000 });
    await expect(zoom).toHaveValue('100');
  });
});

test.describe('Video Editor Keyboard Shortcuts', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    await page.click('button:has-text("Editar video")');
    await expect(page.locator('text=Editor de Videos')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1000);
  });

  test('should play/pause with Space', async ({ page }) => {
    await page.keyboard.press('Space');
    // Should not throw error
  });

  test('should seek with arrow keys', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
  });
});