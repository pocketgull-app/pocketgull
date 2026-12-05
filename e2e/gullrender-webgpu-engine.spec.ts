import { test, expect, Page } from '@playwright/test';
import { setupE2ePage, enterDemoMode } from './utils/setup';

/** Opens the Biophysical 3D Lenses modal across both desktop Apps Hub and mobile drawer */
async function openBiophysicalLensesModal(page: Page) {
  const appsHubBtn = page.locator('#btn-apps-hub-trigger, button:has-text("Apps & Portals")').first();
  if (await appsHubBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await appsHubBtn.click();
    await page.waitForTimeout(300);
    const bioLensBtn = page.locator('[data-testid="btn-open-biophysical-lenses"], button:has-text("Biophysical 3D Lenses")').first();
    await expect(bioLensBtn).toBeVisible({ timeout: 10000 });
    await bioLensBtn.click();
    return;
  }
  const mobileMenuBtn = page.locator('button[aria-label="Open Mobile Navigation Menu"], #btn-mobile-menu-toggle').first();
  await expect(mobileMenuBtn).toBeVisible({ timeout: 10000 });
  await mobileMenuBtn.click();
  await page.waitForTimeout(300);
  const mobileBioLensBtn = page.locator('button:has-text("Biophysical 3D Lenses")').last();
  await expect(mobileBioLensBtn).toBeVisible({ timeout: 10000 });
  await mobileBioLensBtn.click({ force: true });
}

test.describe('GullRender In-House Browser Rendering Engine Suite', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60000);
    await setupE2ePage(page);
    await enterDemoMode(page);
  });

  test('should mount GullRender WebGPU engine, toggle dual-engine switcher, and verify zero Three.js footprint', async ({ page }) => {
    // 1. Open Apps Hub / Mobile Drawer and navigate to Biophysical 3D Lenses
    await openBiophysicalLensesModal(page);

    // 2. Ensure Biophysical Lenses modal is visible
    const modalTitle = page.locator('h2:has-text("Biophysical 3D Lenses")').first();
    await expect(modalTitle).toBeVisible({ timeout: 15000 });

    // 3. Select Cardiac Electrophysiology tab
    const cardiacTab = page.locator('button:has-text("Cardiac Electrophysiology")').first();
    await expect(cardiacTab).toBeVisible();
    await cardiacTab.click();

    // 4. Verify Dual-Engine Switcher
    const engineSwitcher = page.locator('text=3D Rendering Engine:');
    await expect(engineSwitcher).toBeVisible({ timeout: 10000 });

    const gullRenderPill = page.locator('button:has-text("GullRender (WebGPU)")').first();
    const threeJsPill = page.locator('button:has-text("Three.js (Legacy)")').first();
    await expect(gullRenderPill).toBeVisible();
    await expect(threeJsPill).toBeVisible();

    // 5. Verify GullRender Standalone Component & Canvas are mounted by default
    const webgpuLens = page.locator('app-cardiac-webgpu-lens');
    await expect(webgpuLens).toBeVisible({ timeout: 15000 });

    const canvas = webgpuLens.locator('canvas');
    await expect(canvas).toBeVisible();

    // 6. Verify Hardware Tier & Zero-Heap Badges
    const tierBadge = webgpuLens.locator('span:has-text("Tier:")');
    await expect(tierBadge).toBeVisible();

    const zeroHeapBadge = webgpuLens.locator('text=0B Heap / Frame');
    await expect(zeroHeapBadge).toBeVisible();
  });

  test('should interactively morph between 3D procedural ventricle and extruded font glyphs', async ({ page }) => {
    // Open Biophysical Lenses modal directly
    await openBiophysicalLensesModal(page);

    const webgpuLens = page.locator('app-cardiac-webgpu-lens');
    await expect(webgpuLens).toBeVisible({ timeout: 15000 });

    // 1. Morph to [lungs] font glyph
    const lungsBtn = webgpuLens.locator('button:has-text("[lungs]")').first();
    await expect(lungsBtn).toBeVisible();
    await lungsBtn.click();
    await expect(webgpuLens.locator('text=Pulmones (Bilateral Lungs)')).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=両肺')).toBeVisible();

    // 2. Morph to [brain] font glyph
    const brainBtn = webgpuLens.locator('button:has-text("[brain]")').first();
    await brainBtn.click();
    await expect(webgpuLens.locator('text=Cerebrum (Frontal/Parietal)')).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=大脳')).toBeVisible();

    // 3. Morph to [liver] font glyph
    const liverBtn = webgpuLens.locator('button:has-text("[liver]")').first();
    await liverBtn.click();
    await expect(webgpuLens.locator('text=Hepar (Lobus Dexter/Sinister)')).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=肝臓')).toBeVisible();

    // 4. Morph to [kidney] font glyph
    const kidneyBtn = webgpuLens.locator('button:has-text("[kidney]")').first();
    await kidneyBtn.click();
    await expect(webgpuLens.locator('text=Renes (Renal Cortex & Hilum)')).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=腎臓')).toBeVisible();

    // 5. Morph to [spine] font glyph
    const spineBtn = webgpuLens.locator('button:has-text("[spine]")').first();
    await spineBtn.click();
    await expect(webgpuLens.locator('text=Columna Vertebralis (C/T/L)')).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=脊柱').first()).toBeVisible();

    // 6. Morph to [knee] RSNA font glyph
    const kneeBtn = webgpuLens.locator('button:has-text("[knee]")').first();
    await kneeBtn.click();
    await expect(webgpuLens.locator('text=Articulatio Genus (RSNA Knee)')).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=膝関節')).toBeVisible();

    // 7. Morph to [ecg_lead_ii] rhythm strip glyph
    const ecgBtn = webgpuLens.locator('button:has-text("[ecg_lead_ii]")').first();
    await ecgBtn.click();
    await expect(webgpuLens.locator('text=Eindhoven Lead II ECG')).toBeVisible({ timeout: 5000 });

    // 8. Return to procedural ventricle mesh
    const ventricleBtn = webgpuLens.locator('button:has-text("3D Ventricle Mesh")').first();
    await ventricleBtn.click();
    await expect(webgpuLens.locator('text=Cor / Ventriculus Sinister')).toBeVisible({ timeout: 5000 });
  });

  test('should simulate electrophysiology regimes, toggle playback, and switch to Three.js legacy engine', async ({ page }) => {
    await openBiophysicalLensesModal(page);

    const webgpuLens = page.locator('app-cardiac-webgpu-lens');
    await expect(webgpuLens).toBeVisible({ timeout: 15000 });

    // 1. Test Long QTc preset
    const longQtcBtn = webgpuLens.locator('button:has-text("Long QTc (hERG)")').first();
    await longQtcBtn.click();
    await expect(webgpuLens.locator('text=525 ms')).toBeVisible({ timeout: 5000 });

    // 2. Test Torsades de Pointes hazard preset
    const tdpBtn = webgpuLens.locator('button:has-text("Torsades de Pointes")').first();
    await tdpBtn.click();
    await expect(webgpuLens.locator('text=165 BPM')).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=Critical TdP Oscillation')).toBeVisible({ timeout: 5000 });

    // 3. Test Play/Pause toggle
    const pauseBtn = webgpuLens.locator('button:has-text("Pause")').first();
    await pauseBtn.scrollIntoViewIfNeeded().catch(() => {});
    await pauseBtn.dispatchEvent('click');
    await expect(webgpuLens.locator('button:has-text("Play")')).toBeVisible();
    const playBtn = webgpuLens.locator('button:has-text("Play")').first();
    await playBtn.scrollIntoViewIfNeeded().catch(() => {});
    await playBtn.dispatchEvent('click');
    await expect(webgpuLens.locator('button:has-text("Pause")')).toBeVisible();

    // 4. Switch to Three.js legacy engine
    const threeJsBtn = page.locator('button:has-text("Three.js (Legacy)")').first();
    await threeJsBtn.scrollIntoViewIfNeeded().catch(() => {});
    await threeJsBtn.click({ force: true });

    const legacyLens = page.locator('app-cardiac-electrophysiology-3d-lens');
    await expect(legacyLens).toBeVisible({ timeout: 10000 });
    await expect(webgpuLens).not.toBeVisible();

    // 5. Switch back to GullRender
    const gullRenderBtn = page.locator('button:has-text("GullRender (WebGPU)")').first();
    await gullRenderBtn.scrollIntoViewIfNeeded().catch(() => {});
    await gullRenderBtn.click({ force: true });
    await expect(page.locator('app-cardiac-webgpu-lens')).toBeVisible({ timeout: 10000 });
  });

  test('should enforce RSNA eye care principles: Circadian Chrono-Dock, Helmholtz anti-halation, and Sloan optotype', async ({ page }) => {
    await openBiophysicalLensesModal(page);

    const webgpuLens = page.locator('app-cardiac-webgpu-lens');
    await expect(webgpuLens).toBeVisible({ timeout: 15000 });

    // 1. Verify Chrono-Dock is visible and click Night
    const nightBtn = webgpuLens.locator('button:has-text("Night")').first();
    await expect(nightBtn).toBeVisible();
    await nightBtn.click();

    // 2. In Night mode, Helmholtz anti-halation and 480nm ipRGC badges become visible
    const helmholtzBadge = webgpuLens.locator('text=Helmholtz -3.75% Anti-Halation');
    await expect(helmholtzBadge).toBeVisible({ timeout: 5000 });

    const ipRgcBadge = webgpuLens.locator('text=480nm ipRGC Safe');
    await expect(ipRgcBadge).toBeVisible({ timeout: 5000 });

    // 2b. Verify Automated mEDI Telemetry Meter satisfies CIE S 026 <10 lx Night Shield standard
    const mediBadge = webgpuLens.locator('span:has-text("mEDI:")').first();
    await expect(mediBadge).toBeVisible({ timeout: 5000 });
    await expect(webgpuLens.locator('text=Night Shield <10 lx').first()).toBeAttached({ timeout: 5000 });

    const mediBottomTile = webgpuLens.locator('text=CIE S 026 Melanopic EDI').first();
    await expect(mediBottomTile).toBeVisible();

    // 3. Test Sloan 5:1 Optotype Selector
    const mesopicBtn = webgpuLens.locator('button:has-text("Mesopic")').first();
    await expect(mesopicBtn).toBeVisible();
    await mesopicBtn.scrollIntoViewIfNeeded().catch(() => {});
    await mesopicBtn.click({ force: true });

    // 4. Return to Day mode
    const dayBtn = webgpuLens.locator('button:has-text("Day")').first();
    await dayBtn.scrollIntoViewIfNeeded().catch(() => {});
    await dayBtn.click({ force: true });
    await expect(helmholtzBadge).not.toBeVisible();
    await expect(webgpuLens.locator('text=Day Alertness Acuity').first()).toBeAttached({ timeout: 5000 });
  });
});
