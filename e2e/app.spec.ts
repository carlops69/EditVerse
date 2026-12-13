import { test, expect } from '@playwright/test';

test.describe('App General', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
  });

  test('should load without console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });
    
    await page.waitForTimeout(2000);
    
    // Filter out known non-critical errors
    const criticalErrors = errors.filter(e => 
      !e.includes('cache_util_win') &&
      !e.includes('disk_cache') &&
      !e.includes('gpu_disk_cache') &&
      !e.includes('DevTools')
    );
    
    expect(criticalErrors).toHaveLength(0);
  });

  test('should have proper meta tags', async ({ page }) => {
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /EditVerse/);
  });

  test('should be responsive', async ({ page }) => {
    // Test mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.locator('text=EditVerse')).toBeVisible({ timeout: 10000 });
    
    // Test tablet viewport
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.locator('text=EditVerse')).toBeVisible({ timeout: 10000 });
    
    // Test desktop viewport
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect(page.locator('text=EditVerse')).toBeVisible({ timeout: 10000 });
  });

  test('should have proper ARIA attributes', async ({ page }) => {
    // Check main landmarks - use more flexible selector
    await expect(page.locator('main, [role="main"]')).toBeVisible({ timeout: 10000 });
    // Navigation tabs
    await expect(page.locator('nav[role="tablist"], [role="tablist"]')).toBeVisible({ timeout: 10000 });
    
    // Check buttons have labels
    const buttons = page.locator('button');
    const count = await buttons.count();
    for (let i = 0; i < count; i++) {
      const btn = buttons.nth(i);
      const ariaLabel = await btn.getAttribute('aria-label');
      const text = await btn.textContent();
      // Button should have either aria-label or visible text
      expect(ariaLabel || text?.trim()).toBeTruthy();
    }
  });

  test('should handle keyboard navigation', async ({ page }) => {
    // Tab through focusable elements
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible({ timeout: 10000 });
    
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible({ timeout: 10000 });
  });

  test('should persist theme preference', async ({ page }) => {
    await page.click('button[aria-label="Configuración"]');
    await page.waitForTimeout(500);
    await page.click('button[role="tab"]:has-text("Apariencia")');
    await page.waitForTimeout(500);
    await page.click('button:has-text("Oscuro")');
    
    // Reload page
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Theme should persist
    await expect(page.locator('html')).toHaveClass(/dark/, { timeout: 10000 });
  });

  test('should persist language preference', async ({ page }) => {
    await page.click('button[aria-label="Configuración"]');
    await page.waitForTimeout(500);
    await page.click('button[role="tab"]:has-text("Idioma")');
    await page.waitForTimeout(500);
    await page.click('button:has-text("English")');
    
    // Reload page
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Language should persist
    await expect(page.locator('text=Settings')).toBeVisible({ timeout: 10000 });
  });
});

test.describe.skip('Electron Integration (only works in Electron)', () => {
  test('should have electronAPI exposed', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    const hasElectronAPI = await page.evaluate(() => {
      return typeof window.electronAPI !== 'undefined';
    });
    
    expect(hasElectronAPI).toBe(true);
  });

  test('should have versions object', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    const versions = await page.evaluate(() => {
      return window.versions;
    });
    
    expect(versions).toBeDefined();
    expect(typeof versions.node).toBe('function');
    expect(typeof versions.chrome).toBe('function');
    expect(typeof versions.electron).toBe('function');
  });
});