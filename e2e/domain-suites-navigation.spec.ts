import { test, expect } from '@playwright/test';
import { setupE2ePage, enterDemoMode, ensureAnalysisVisible } from './utils/setup';

test.describe('10-Dimensional Domain Suites E2E Verification', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(90000);
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('pg_tour_seen', '1');
        window.localStorage.setItem('pg_data_consent_v1', 'true');
        window.localStorage.setItem('pocketgull_pin_unlocked', 'true');
        window.localStorage.setItem('pg_splash_dismissed', 'true');
      } catch (e) {}
    });
    await setupE2ePage(page);
  });

  test('should display 10-Dimensional Unified Paradigm Synthesizer & navigate all 10 domain suites', async ({ page }) => {
    // Perform full login and enter demo mode
    await enterDemoMode(page);

    // Switch to Analysis panel if on mobile/tablet viewports
    await ensureAnalysisVisible(page);

    // Toggle viewMode to 'suites' in AnalysisContainerComponent
    const domainSuitesToggle = page.getByTestId('toggle-suites').first();
    await expect(domainSuitesToggle).toBeAttached({ timeout: 30000 });
    await domainSuitesToggle.evaluate((el: HTMLElement) => el.click());
    await page.waitForTimeout(400);

    // Verify Unified Paradigm Synthesizer Card is rendered
    const synthesizerHeader = page.locator('h3:has-text("10-Dimensional Unified Paradigm Health Vector")');
    await expect(synthesizerHeader).toBeVisible({ timeout: 20000 });

    // Click "All Paradigms" toggle once to reveal all 12 domain suites
    const showAllBtn = page.locator('button[aria-label="Toggle all domain suite paradigms view"]').first();
    await expect(showAllBtn).toBeVisible({ timeout: 10000 });
    const toggleLabel = (await showAllBtn.innerText().catch(() => '')) || '';
    if (!toggleLabel.includes('High-Signal Only')) {
      await showAllBtn.evaluate((el: HTMLElement) => el.click());
      await page.waitForTimeout(300);
    }

    // Define suite tab names to test
    const suites = [
      'Biomedical & Diagnostic',
      'Therapeutics & Botanical',
      'Nutritional & Metabolic',
      'Kinetic & Recovery',
      'Turing Formal Logic',
      'Nobel Evidence Engine',
      'AAAS Science Breakthroughs',
      'Lasker & Breakthrough',
      'Eastern TCM Jing-Luo',
      'Ayurvedic Tridosha'
    ];

    for (const suiteName of suites) {
      const tabButton = page.locator(`app-domain-suites-navigator button:has-text("${suiteName}")`).first();
      await expect(tabButton).toBeVisible({ timeout: 10000 });
      await tabButton.evaluate((el: HTMLElement) => el.click());
      await page.waitForTimeout(150);
    }
  });
});
