import { test, expect } from '@playwright/test';

test.describe('Photo Editor', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    // Navigate to photo editor
    await page.click('button:has-text("Editar foto")');
    await expect(page.locator('text=Editor de Fotos')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('canvas')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1000);
  });

  test('should show photo editor toolbar with tools', async ({ page }) => {
    await expect(page.locator('button[aria-label="Seleccionar"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Recortar"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Rotar"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Filtros"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Ajustes"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Texto"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Dibujar"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Stickers"]')).toBeVisible({ timeout: 10000 });
  });

  test('should switch between tools', async ({ page }) => {
    await page.click('button[aria-label="Recortar"]');
    await expect(page.locator('text=Libre')).toBeVisible({ timeout: 10000 });
    
    await page.click('button[aria-label="Filtros"]');
    await expect(page.locator('text=Sin filtro')).toBeVisible({ timeout: 10000 });
    
    await page.click('button[aria-label="Ajustes"]');
    await expect(page.locator('text=Brillo')).toBeVisible({ timeout: 10000 });
  });

  test('should apply filter', async ({ page }) => {
    await page.click('button[aria-label="Filtros"]');
    // Click on a filter (e.g., Grayscale)
    await page.click('button:has-text("Blanco y negro")');
    // Canvas should update
    await page.waitForTimeout(500);
  });

  test('should adjust brightness/contrast', async ({ page }) => {
    await page.click('button[aria-label="Ajustes"]');
    
    // Find brightness slider and drag it
    const brightnessSlider = page.locator('input[type="range"]').first();
    await brightnessSlider.evaluate(el => {
      el.value = '150';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    
    await page.waitForTimeout(300);
  });

  test('should add text', async ({ page }) => {
    await page.click('button[aria-label="Texto"]');
    await page.click('button:has-text("Agregar texto")');
    
    // Click on canvas to place text
    await page.click('canvas', { position: { x: 200, y: 200 } });
    
    // Text should be added
    await expect(page.locator('input[placeholder="Escribe tu texto..."]')).toBeVisible({ timeout: 10000 });
  });

  test('should have undo/redo buttons', async ({ page }) => {
    await expect(page.locator('button[aria-label="Deshacer"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button[aria-label="Rehacer"]')).toBeVisible({ timeout: 10000 });
  });

  test('should export image', async ({ page }) => {
    // This test verifies the export button exists
    await expect(page.locator('button[aria-label="Exportar"]')).toBeVisible({ timeout: 10000 });
  });

  test('should have sidebar with projects', async ({ page }) => {
    await expect(page.locator('text=Editor de Fotos')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=No hay fotos')).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Photo Editor Keyboard Shortcuts', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    await page.click('button:has-text("Editar foto")');
    await expect(page.locator('text=Editor de Fotos')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(1000);
  });

  test('should undo with Ctrl+Z', async ({ page }) => {
    await page.keyboard.press('Control+z');
    // Should not throw error
  });

  test('should redo with Ctrl+Y', async ({ page }) => {
    await page.keyboard.press('Control+y');
    // Should not throw error
  });

  test('should switch tools with keyboard', async ({ page }) => {
    await page.keyboard.press('KeyV'); // Select
    await page.keyboard.press('KeyC'); // Crop
    await page.keyboard.press('KeyR'); // Rotate
    await page.keyboard.press('KeyF'); // Filter
    await page.keyboard.press('KeyA'); // Adjust
    await page.keyboard.press('KeyT'); // Text
    await page.keyboard.press('KeyB'); // Brush
    await page.keyboard.press('KeyS'); // Sticker
  });
});