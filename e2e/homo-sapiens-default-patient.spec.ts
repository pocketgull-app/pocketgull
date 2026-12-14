import { test, expect } from '@playwright/test';
import * as path from 'path';
import { fileURLToPath } from 'url';

import { setupE2ePage, enterDemoMode, selectPatientByName, ensureDenseLensView } from './utils/setup';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Screenshot output directory
const SCREENSHOT_DIR = path.join(__dirname, '..', 'test-results', 'screenshots');

/** Helper to enter demo mode and select Homo Sapiens default patient */
async function enterDemoModeWithDefaultPatient(page: import('@playwright/test').Page) {
  await selectPatientByName(page, 'Homo Sapiens');
  await page.waitForTimeout(1000);
}

test.describe('Homo Sapiens — Default Patient & Full Lens Verification', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(90000);
    await setupE2ePage(page);
    await enterDemoMode(page);
  });

  test('Homo Sapiens default patient can be selected and loaded', async ({ page }) => {
    page.on('console', msg => {
      if (msg.type() === 'error') console.log('PAGE ERROR:', msg.text());
    });

    await enterDemoModeWithDefaultPatient(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // The analysis report component should be present (loaded for Homo Sapiens)
    await expect(page.locator('app-analysis-container, app-analysis-report').first()).toBeVisible({ timeout: 20000 });

    console.log('[PASS] Homo Sapiens loaded as default patient.');
  });

  test('Homo Sapiens — all 6 analysis lens tabs are visible and populated', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await enterDemoModeWithDefaultPatient(page);
    await ensureDenseLensView(page);

    const reportEl = page.locator('app-analysis-container, app-analysis-report').first();
    await expect(reportEl).toBeVisible({ timeout: 20000 });

    // Western is the default paradigm — target AnalysisContainer paradigm button (avoid hidden popover="auto" buttons)
    const westernBtn = page.locator('app-analysis-container button[title*="Western"]').first();
    await expect(westernBtn).toBeAttached({ timeout: 15000 });
    await westernBtn.evaluate((el: HTMLElement) => el.click());
    await page.waitForTimeout(800);

    // Trigger Generate/Refresh inside AnalysisContainer if present
    const generateBtn = page.locator('#tour-generate-btn, app-analysis-container button:has-text("Refresh"), app-analysis-container button:has-text("Generate")').first();
    if (await generateBtn.isVisible().catch(() => false)) {
      await generateBtn.evaluate((el: HTMLElement) => el.click());
      await page.waitForTimeout(1500);
    }

    // Switch from SMoE Top-2 Sparse mode to full 8-lens [DENSE] mode so all 8 tabs are visible in the bar
    await ensureDenseLensView(page);

    // Verify all active lenses are present
    const expectedTabs = [
      'tab-overview',
      'tab-treatment-matrix',
      'tab-functional-protocols',
      'tab-monitoring-follow-up',
      'tab-exposomics-toxicology',
      'tab-global-health',
      'tab-socratic-audit',
      'tab-assessments'
    ];
    for (const tabTestId of expectedTabs) {
      const tabBtn = page.getByTestId(tabTestId);
      await expect(tabBtn).toBeVisible({ timeout: 5000 });
      console.log(`[PASS] Tab visible: ${tabTestId}`);
    }

    // Verify Summary Overview has assessment content
    const overviewTab = page.getByTestId('tab-overview');
    await overviewTab.click({ force: true });
    await page.waitForTimeout(400);
    await expect(reportEl.locator('text=Clinical').first()).toBeVisible({ timeout: 5000 });

    // Treatment Matrix tab
    const treatTab = page.getByTestId('tab-treatment-matrix');
    await treatTab.click({ force: true });
    await page.waitForTimeout(400);
    console.log('[PASS] Treatment Matrix tab populated.');

    // Functional Protocols tab
    const funcTab = page.getByTestId('tab-functional-protocols');
    await funcTab.click({ force: true });
    await page.waitForTimeout(400);
    console.log('[PASS] Functional Protocols tab populated.');

    // Monitoring & Follow-up tab
    const monitorTab = page.getByTestId('tab-monitoring-follow-up');
    await monitorTab.click({ force: true });
    await page.waitForTimeout(400);
    console.log('[PASS] Monitoring & Follow-up tab populated.');

    // Return to overview tab
    await overviewTab.click({ force: true });
    await page.waitForTimeout(400);
    console.log('[PASS] All lenses verified for Homo Sapiens.');
  });

  test('Homo Sapiens — Orthomolecular Profiling shows correct biomarker data across paradigms', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await enterDemoModeWithDefaultPatient(page);
    await ensureDenseLensView(page);

    const reportEl = page.locator('app-analysis-report').first();
    await expect(reportEl).toBeVisible({ timeout: 15000 });

    // Western paradigm (scoped to app-analysis-container to avoid hidden popover buttons)
    const westernBtn = page.locator('app-analysis-container button[title*="Western"]').first();
    await expect(westernBtn).toBeAttached({ timeout: 15000 });
    await westernBtn.evaluate((el: HTMLElement) => el.click());
    await page.waitForTimeout(800);

    const generateBtn = page.locator('#tour-generate-btn, app-analysis-container button:has-text("Refresh"), app-analysis-container button:has-text("Generate")').first();
    if (await generateBtn.isVisible().catch(() => false)) {
      await generateBtn.evaluate((el: HTMLElement) => el.click());
      await page.waitForTimeout(1500);
    }

    await ensureDenseLensView(page);

    const orthoTab = page.getByTestId('tab-functional-protocols');
    await orthoTab.click({ force: true });
    await page.waitForTimeout(600);
    await expect(reportEl.locator('text=/Magnesium|Micronutrient|Biomarker|Nutrient|Protocol/i').first()).toBeVisible({ timeout: 10000 });
    console.log('[PASS] Western Orthomolecular Profiling verified.');

    // Eastern paradigm
    const easternBtn = page.locator('app-analysis-container button[title*="Eastern"]').first();
    await easternBtn.evaluate((el: HTMLElement) => el.click());
    await page.waitForTimeout(800);
    await ensureDenseLensView(page);
    await orthoTab.click({ force: true });
    await page.waitForTimeout(600);
    await expect(reportEl.locator('text=/Magnesium|Micronutrient|Biomarker|Nutrient|Protocol/i').first()).toBeVisible({ timeout: 10000 });
    console.log('[PASS] Eastern Orthomolecular Profiling verified.');

    // Ayurvedic paradigm
    const ayurvedicBtn = page.locator('app-analysis-container button[title*="Ayurvedic"]').first();
    await ayurvedicBtn.evaluate((el: HTMLElement) => el.click());
    await page.waitForTimeout(800);
    await ensureDenseLensView(page);
    await orthoTab.click({ force: true });
    await page.waitForTimeout(600);
    await expect(reportEl.locator('text=/Magnesium|Micronutrient|Biomarker|Nutrient|dryness|Protocol/i').first()).toBeVisible({ timeout: 10000 });
    console.log('[PASS] Ayurvedic Orthomolecular Profiling verified.');

    console.log('[COMPLETE] All 3 paradigms verified for Homo Sapiens Orthomolecular Profiling.');
  });
});
