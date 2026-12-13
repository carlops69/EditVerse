import { test, expect } from '@playwright/test';

test.describe('Settings Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    // Navigate to settings
    await page.click('button[aria-label="Configuración"]');
    await expect(page.locator('text=Configuración')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(500);
  });

  test('should show settings tabs', async ({ page }) => {
    await expect(page.locator('button[role="tab"]:has-text("General")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[role="tab"]:has-text("Apariencia")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[role="tab"]:has-text("Idioma")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[role="tab"]:has-text("Actualizaciones")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[role="tab"]:has-text("Acerca de")')).toBeVisible({ timeout: 10000 });
  });

  test('should switch between tabs', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Apariencia")');
    await expect(page.locator('text=Tema')).toBeVisible({ timeout: 10000 });
    
    await page.click('button[role="tab"]:has-text("Idioma")');
    await expect(page.locator('text=Seleccionar idioma')).toBeVisible({ timeout: 10000 });
    
    await page.click('button[role="tab"]:has-text("Actualizaciones")');
    await expect(page.locator('text=Versión actual')).toBeVisible({ timeout: 10000 });
  });

  test('should change theme', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Apariencia")');
    
    // Click dark theme
    await page.click('button:has-text("Oscuro")');
    await expect(page.locator('html')).toHaveClass(/dark/, { timeout: 10000 });
    
    // Click light theme
    await page.click('button:has-text("Claro")');
    await expect(page.locator('html')).not.toHaveClass(/dark/, { timeout: 10000 });
  });

  test('should change language', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Idioma")');
    
    await page.click('button:has-text("English")');
    await expect(page.locator('text=Settings')).toBeVisible({ timeout: 10000 });
    
    await page.click('button:has-text("Español")');
    await expect(page.locator('text=Configuración')).toBeVisible({ timeout: 10000 });
  });

  test('should change accent color', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Apariencia")');
    
    // Click on a color swatch
    const colorButtons = page.locator('.color-swatch');
    await colorButtons.nth(2).click();
    await expect(colorButtons.nth(2)).toHaveClass(/active/, { timeout: 10000 });
  });

  test('should show current version', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Actualizaciones")');
    await expect(page.locator('text=v1.0.0')).toBeVisible({ timeout: 10000 });
  });

  test('should have check updates button', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Actualizaciones")');
    await expect(page.locator('button:has-text("Buscar actualizaciones")')).toBeVisible({ timeout: 10000 });
  });

  test('should have auto-check toggle', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Actualizaciones")');
    await expect(page.locator('input[type="checkbox"]')).toBeVisible({ timeout: 10000 });
  });

  test('should show about info', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("Acerca de")');
    await expect(page.locator('text=EditVerse')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Gratis')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Open Source')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('a:has-text("GitHub")')).toBeVisible({ timeout: 10000 });
  });

  test('should have default save folder selector', async ({ page }) => {
    await page.click('button[role="tab"]:has-text("General")');
    await expect(page.locator('button:has-text("Elegir carpeta")')).toBeVisible({ timeout: 10000 });
  });
});