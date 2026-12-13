import { test, expect } from '@playwright/test';

test.describe('Home Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Wait for the page to fully render including Framer Motion animations
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
  });

  test('should load home page with correct title', async ({ page }) => {
    await expect(page).toHaveTitle(/EditVerse/);
  });

  test('should show hero section with app name', async ({ page }) => {
    await expect(page.locator('text=EditVerse')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Editor profesional de fotos y videos')).toBeVisible({ timeout: 10000 });
  });

  test('should have navigation buttons for photo and video', async ({ page }) => {
    // These buttons are in the HomePage hero section
    await expect(page.locator('button:has-text("Editar foto")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button:has-text("Editar video")')).toBeVisible({ timeout: 10000 });
  });

  test('should navigate to photo editor when clicking photo button', async ({ page }) => {
    await page.click('button:has-text("Editar foto")');
    await expect(page.locator('text=Editor de Fotos')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('canvas')).toBeVisible({ timeout: 10000 });
  });

  test('should navigate to video editor when clicking video button', async ({ page }) => {
    await page.click('button:has-text("Editar video")');
    await expect(page.locator('text=Editor de Videos')).toBeVisible({ timeout: 10000 });
  });

  test('should have drag and drop zone', async ({ page }) => {
    await expect(page.locator('text=Arrastra y suelta una foto o video')).toBeVisible({ timeout: 10000 });
  });

  test('should show features section', async ({ page }) => {
    await expect(page.locator('text=Características principales')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Editor de Fotos Profesional')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Editor de Videos Potente')).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Navigation Keyboard Shortcuts', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
  });

  test('should navigate to photo editor with Ctrl+2', async ({ page }) => {
    await page.keyboard.press('Control+2');
    await expect(page.locator('text=Editor de Fotos')).toBeVisible({ timeout: 10000 });
  });

  test('should navigate to video editor with Ctrl+3', async ({ page }) => {
    await page.keyboard.press('Control+3');
    await expect(page.locator('text=Editor de Videos')).toBeVisible({ timeout: 10000 });
  });

  test('should navigate to settings with Ctrl+4', async ({ page }) => {
    await page.keyboard.press('Control+4');
    await expect(page.locator('text=Configuración')).toBeVisible({ timeout: 10000 });
  });
});