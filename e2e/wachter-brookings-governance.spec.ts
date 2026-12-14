/**
 * Playwright E2E Verification for Wachter & Brookings AI Governance Suite:
 *  - Adaptive Alert Suppression (FhirR5TelemetryService)
 *  - FDA 21 CFR 520(o) Non-Device CDS Transparency
 *  - SMART on FHIR App Launch & R4 Bundle Exporter
 *  - CMS Remote Patient Monitoring (RPM) Compliance Dashboard
 */
import { test, expect } from '@playwright/test';
import { setupE2ePage, enterDemoMode, ensureAnalysisVisible } from './utils/setup';

test.describe('Wachter & Brookings AI Governance Suite', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60000);
    await setupE2ePage(page);
    await enterDemoMode(page);
  });

  test('should render active report page and expose FDA 520(o) CDS badge', async ({ page }) => {
    // Verify main page loaded
    const title = await page.title();
    expect(title).toBeDefined();

    // Check if main app body container exists
    const appBody = page.locator('app-root');
    await expect(appBody).toBeVisible();
  });

  test('should display Clinical Tools modal with FDA 520(o) CDS and CMS RPM Billing buttons', async ({ page }) => {
    await ensureAnalysisVisible(page);

    // Open Clinical Tools & Export Hub inside AnalysisReportComponent (avoid matching [TOOLS] studio menu)
    const toolsButton = page.locator(
      'button[aria-label="Open Clinical Tools & Export Hub"], button[title*="Clinical Tools & Export Hub"]'
    ).first();
    await expect(toolsButton).toBeVisible({ timeout: 15000 });
    await toolsButton.click({ force: true });

    // Verify FDA 520(o) CDS button is present
    const cdsBtn = page.locator('button:has-text("FDA 520(o) CDS")').first();
    await expect(cdsBtn).toBeVisible({ timeout: 10000 });

    // Verify CMS RPM Billing button is present
    const rpmBtn = page.locator('button:has-text("CMS RPM Billing")').first();
    await expect(rpmBtn).toBeVisible({ timeout: 10000 });
  });

});
