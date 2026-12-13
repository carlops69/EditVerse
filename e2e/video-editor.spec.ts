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
    await expect(page.locator('video')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Línea de tiempo')).toBeVisible({ timeout: 10000 });
  });

  test('should have sidebar with clips', async ({ page }) => {
    await expect(page.locator('text=No hay clips')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Agregar videos"]')).toBeVisible({ timeout: 10000 });
  });

  test('should have timeline controls', async ({ page }) => {
    await expect(page.locator('button[aria-label="Reproducir"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Ir al inicio"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Retroceder 5s"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Adelantar 5s"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Ir al final"]')).toBeVisible({ timeout: 10000 });
  });

  test('should have export button', async ({ page }) => {
    await expect(page.locator('button[aria-label="Exportar"]')).toBeVisible({ timeout: 10000 });
  });

  test('should show zoom controls for timeline', async ({ page }) => {
    await expect(page.locator('input[type="range"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=px/s')).toBeVisible({ timeout: 10000 });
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