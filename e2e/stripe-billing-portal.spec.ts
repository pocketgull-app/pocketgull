import { test, expect } from '@playwright/test';
import { setupE2ePage, enterDemoMode } from './utils/setup';


/** Helper to open Billing modal across desktop and mobile viewports */
async function openBillingModal(page: import('@playwright/test').Page) {
  const directBtn = page.locator('#btn-footer-subscriptions, button:has-text("Subscriptions & Billing"), button:has-text("Subscriptions"), button:has-text("Billing & Subscription"), button:has-text("Billing & Plan")').first();
  if (await directBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await directBtn.click({ force: true });
    return;
  }
  // Open via Apps & Clinical Portals Hub
  const appsHubBtn = page.locator('#btn-apps-hub-trigger, button:has-text("Apps & Portals")').first();
  if (await appsHubBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await appsHubBtn.click();
    await page.waitForTimeout(300);
    const billingOpt = page.locator('button', { hasText: /billing & pricing|billing & subscription|subscriptions/i }).first();
    if (await billingOpt.isVisible({ timeout: 1500 }).catch(() => false)) {
      await billingOpt.click();
      return;
    }
  }
  // Open via Mobile Menu Drawer if visible
  const mobileMenuBtn = page.locator('button[aria-label="Open Mobile Navigation Menu"], #btn-mobile-menu-toggle').first();
  if (await mobileMenuBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await mobileMenuBtn.click({ force: true });
    await page.waitForTimeout(400);
    const mobileBillingBtn = page.locator('button', { hasText: /billing & subscription|subscriptions/i }).last();
    await mobileBillingBtn.scrollIntoViewIfNeeded().catch(() => {});
    await mobileBillingBtn.click({ force: true });
  }
}

test.describe('Stripe Billing & Self-Service Customer Portal E2E Suite', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60000);
    await setupE2ePage(page);
    await enterDemoMode(page);
  });

  test('should open Billing & Subscription modal and display active plan metrics', async ({ page }) => {
    // 1. Open Billing Modal
    await openBillingModal(page);

    // 2. Verify Billing & Subscription modal dialog opens
    const modalDialog = page.locator('div[role="dialog"]');
    await expect(modalDialog).toBeVisible({ timeout: 10000 });
    await expect(modalDialog).toContainText(/billing & subscription/i);

    // 3. Verify Active Plan badge & API usage progress indicators
    await expect(modalDialog).toContainText(/clinical pro active/i);
    await expect(modalDialog).toContainText(/clinical pro/i);
    await expect(modalDialog).toContainText(/4,281/i);
    await expect(modalDialog).toContainText(/10,000 queries/i);

    // 4. Verify Upgrade to Enterprise & Manage Subscription buttons exist
    const upgradeBtn = modalDialog.locator('button', { hasText: /upgrade to enterprise/i });
    const portalBtn = modalDialog.locator('button', { hasText: /manage subscription/i });

    await expect(upgradeBtn).toBeVisible();
    await expect(portalBtn).toBeVisible();
  });

  test('should trigger Stripe Checkout Session API with correct priceId payload', async ({ page }) => {
    let capturedCheckoutPayload: any = null;

    // Route intercept /api/billing/checkout to verify API contract & return mock checkout URL
    await page.route('**/api/billing/checkout', async (route) => {
      const request = route.request();
      if (request.method() === 'POST') {
        capturedCheckoutPayload = JSON.parse(request.postData() || '{}');
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          url: 'https://checkout.stripe.com/c/pay/cs_test_mock_session_123456789'
        })
      });
    });

    // 1. Open Billing Modal
    await openBillingModal(page);

    const modalDialog = page.locator('div[role="dialog"]');
    await expect(modalDialog).toBeVisible();

    // 2. Click Upgrade to Enterprise button
    const upgradeBtn = modalDialog.locator('button', { hasText: /upgrade to enterprise/i });
    await upgradeBtn.click({ force: true });

    // 3. Assert captured API payload matches Stripe expectations
    await expect.poll(() => capturedCheckoutPayload).not.toBeNull();
    expect(capturedCheckoutPayload.priceId).toBe('price_1U3KRiBK1Sz8xlZGqjW4dJfp');
    expect(capturedCheckoutPayload.customerEmail).toBe('admin@demo-tenant.com');
  });

  test('should trigger Stripe Customer Portal Session API for self-service subscription management', async ({ page }) => {
    let capturedPortalPayload: any = null;

    // Route intercept /api/billing/portal to verify customer email payload & return portal session URL
    await page.route('**/api/billing/portal', async (route) => {
      const request = route.request();
      if (request.method() === 'POST') {
        capturedPortalPayload = JSON.parse(request.postData() || '{}');
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          url: 'https://billing.stripe.com/p/session/test_mock_portal_987654321'
        })
      });
    });

    // 1. Open Billing Modal
    await openBillingModal(page);

    const modalDialog = page.locator('div[role="dialog"]');
    await expect(modalDialog).toBeVisible();

    // 2. Click Manage Subscription button
    const portalBtn = modalDialog.locator('button', { hasText: /manage subscription/i });
    await portalBtn.click({ force: true });

    // 3. Assert captured API payload matches customer portal expectations
    await expect.poll(() => capturedPortalPayload).not.toBeNull();
    expect(capturedPortalPayload.customerEmail).toBe('admin@demo-tenant.com');
  });
});
