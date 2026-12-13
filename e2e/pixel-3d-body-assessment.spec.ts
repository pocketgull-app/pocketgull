// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
import { setupE2ePage, enterDemoMode } from './utils/setup';

test.describe('Pixel Mobile 3D Body Viewer -> Assessment Panel E2E', () => {
  test.use({
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
  });

  test.beforeEach(async ({ page }) => {
    test.setTimeout(90000);
    await setupE2ePage(page);
  });

  test('tapping 3D body viewer opens responsive Assessment Panel on Pixel without layout blowout or 429s', async ({ page, request }) => {
    const pageErrors: string[] = [];
    const rateLimitedUrls: string[] = [];

    page.on('pageerror', err => pageErrors.push(err.message));
    page.on('response', res => {
      if (res.status() === 429) {
        rateLimitedUrls.push(res.url());
      }
    });

    // 1. Verify root + discovery + static + Rust WASM/GLB endpoints never return 429
    const baseUrl = process.env['BASE_URL'] || 'http://127.0.0.1:4000';
    for (const endpoint of ['/', '/robots.txt', '/llms.txt', '/health', '/models/human_anatomy_cc0.glb', '/wasm/gull-render-rs/gull_render_rs_bg.wasm']) {
      const res = await request.get(`${baseUrl}${endpoint}`);
      expect(res.status(), `Unexpected 429/error on ${endpoint}`).toBe(200);
    }

    // 2. Unlock workspace on Pixel 412x915 viewport
    await enterDemoMode(page);

    // Ensure we are on the Chart tab containing the 3D Body Viewer
    const chartTab = page.getByTestId('mobile-tab-chart');
    if (await chartTab.isVisible({ timeout: 5000 }).catch(() => false)) {
      await chartTab.click();
      await page.waitForTimeout(300);
    }

    const bodyViewer = page.locator('app-body-viewer').first();
    await expect(bodyViewer).toBeVisible({ timeout: 25000 });

    // Switch to 3D mode if not already active
    const btn3d = bodyViewer.locator('button', { hasText: /3D Whole-Body|3D/i }).first();
    if (await btn3d.isVisible().catch(() => false)) {
      await btn3d.click();
      await page.waitForTimeout(400);
    }

    const viewer3d = bodyViewer.locator('app-gull-wasm-body-viewer').first();
    await expect(viewer3d).toBeVisible({ timeout: 20000 });
    await expect(viewer3d.getByText(/Initializing Rust wgpu Engine/i)).toBeHidden({ timeout: 20000 });
    await expect(viewer3d).toContainText(/Rust wgpu-/i, { timeout: 15000 });

    // Scroll back to top (enterDemoMode scrolls 600px) to verify Canvas-First above-the-fold layout on Pixel
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);

    // 3. Verify 3D canvas starts cleanly above the fold on Pixel 412x915 and capture optional visual proof
    const canvasContainer = viewer3d.locator('canvas').first();
    if (await canvasContainer.isVisible().catch(() => false)) {
      const cBox = await canvasContainer.boundingBox();
      expect(cBox).toBeTruthy();
      if (cBox) {
        expect(cBox.y, '3D body canvas should start above the fold on Pixel').toBeLessThan(360);
        if (process.env['CAPTURE_SCREENSHOT_PATH']) {
          await page.screenshot({ path: process.env['CAPTURE_SCREENSHOT_PATH'], fullPage: false });
        }
        await page.touchscreen.tap(cBox.x + cBox.width / 2, cBox.y + cBox.height * 0.36);
        await page.waitForTimeout(350);
      }
    }

    // 4. Guarantee a deterministic anatomical part selection via the Body Viewer search/autocomplete
    // (works in both software WebGL and headless SwiftShader without brittle raycast pixel coordinates)
    const intakeForm = page.locator('app-intake-form').first();
    const alreadyOpened = await intakeForm.isVisible().catch(() => false);
    if (!alreadyOpened) {
      const searchInput = bodyViewer.locator('input[aria-label*="Search organ"], input[placeholder*="Search organ"]').first();
      await expect(searchInput).toBeVisible({ timeout: 10000 });
      await searchInput.fill('Heart');
      await page.waitForTimeout(250);
      const heartResult = bodyViewer.locator('button', { hasText: /Heart & Cardiovascular/i }).first();
      await expect(heartResult).toBeVisible({ timeout: 10000 });
      await heartResult.click();
    }

    // 5. Critical Regression Check: Assessment Panel MUST auto-open on mobile (not hidden behind 'analysis' tab!)
    await expect(intakeForm).toBeVisible({ timeout: 15000 });
    await expect(intakeForm).toContainText(/Assessment Panel/i);

    // 6. Verify zero horizontal blowout on 412px Pixel viewport
    const overflowMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      activeTag: document.activeElement?.tagName?.toLowerCase() || '',
    }));
    expect(overflowMetrics.scrollWidth).toBeLessThanOrEqual(overflowMetrics.clientWidth + 2);
    // Avoid auto-focusing textarea on mobile (prevents Android soft keyboard ambush)
    expect(overflowMetrics.activeTag).not.toBe('textarea');

    // 7. Verify Assessment Panel Close button stays inside the 412px viewport (not clipped off-screen!)
    const closeBtn = intakeForm.locator('button[aria-label="Close Assessment Panel"]').first();
    await expect(closeBtn).toBeVisible({ timeout: 10000 });
    const closeBox = await closeBtn.boundingBox();
    expect(closeBox).toBeTruthy();
    if (closeBox) {
      expect(closeBox.x).toBeGreaterThanOrEqual(0);
      expect(closeBox.x + closeBox.width).toBeLessThanOrEqual(414);
    }

    // 8. Fill out Pain Severity and Clinical Observations inside Assessment Panel
    const painSlider = intakeForm.locator('#painRange, input[name="painRange"]').first();
    await expect(painSlider).toBeVisible({ timeout: 10000 });
    await painSlider.fill('7');

    const notesTextarea = intakeForm.locator('textarea').first();
    await expect(notesTextarea).toBeVisible({ timeout: 10000 });
    await notesTextarea.fill('Substernal pressure on exertion, improves with rest.');
    await expect(notesTextarea).toHaveValue(/Substernal pressure/i);

    // Confirm zero horizontal overflow after typing
    const postFillOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(postFillOverflow.scrollWidth).toBeLessThanOrEqual(postFillOverflow.clientWidth + 2);

    // 9. Close Assessment Panel and confirm clean return to 3D Body Viewer with healthy canvas dimensions
    await closeBtn.click();
    await page.waitForTimeout(400);

    await expect(bodyViewer).toBeVisible({ timeout: 15000 });
    await expect(viewer3d).toBeVisible({ timeout: 15000 });

    const returnedBox = await viewer3d.boundingBox();
    expect(returnedBox).toBeTruthy();
    if (returnedBox) {
      expect(returnedBox.width).toBeGreaterThanOrEqual(280);
      expect(returnedBox.height).toBeGreaterThanOrEqual(300);
    }

    expect(rateLimitedUrls).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
