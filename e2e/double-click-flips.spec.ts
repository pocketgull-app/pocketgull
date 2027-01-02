import { test, expect } from '@playwright/test';
import { setupE2ePage, enterDemoMode } from './utils/setup';

test.describe('Double Click State Machines & Card Flips Suite', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(120000);
    await setupE2ePage(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await enterDemoMode(page);
  });

  test('flips Clinical Triage Risk card on real dblclick and returns cleanly on second dblclick and return badge gestures', async ({ page }) => {
    const triageCard = page.getByTestId('triage-risk-flip-card');
    await expect(triageCard).toBeVisible({ timeout: 15000 });
    await triageCard.scrollIntoViewIfNeeded();

    const inner3d = triageCard.locator('.transform-style-3d').first();
    await expect(inner3d).not.toHaveClass(/rotate-y-180/);

    // 1. Real browser double-click on card body flips to Plain-Language Health Summary
    await triageCard.dblclick({ position: { x: 40, y: 40 } });
    await expect(inner3d).toHaveClass(/rotate-y-180/);
    await expect(triageCard.getByText('Plain-Language Health Summary')).toBeVisible();

    // 2. Second real browser double-click on back face returns to Clinical Triage Risk
    await triageCard.dblclick({ position: { x: 40, y: 40 } });
    await expect(inner3d).not.toHaveClass(/rotate-y-180/);

    // 3. Double-clicking the "dblclick 🔄 flip" badge flips ONCE (must not double-toggle back)
    const flipBadge = triageCard.getByRole('button', { name: /dblclick .* flip/i }).first();
    await flipBadge.dblclick();
    await expect(inner3d).toHaveClass(/rotate-y-180/);

    // 4. Clicking or double-clicking the back-face return affordance returns ONCE to front face
    const returnBtn = triageCard.getByRole('button', { name: /return to clinical risk metrics|flip back/i }).first();
    await returnBtn.dblclick();
    await expect(inner3d).not.toHaveClass(/rotate-y-180/);
  });

  test('flips Sentinel Containment Directive card on real dblclick and returns on second dblclick', async ({ page }) => {
    const directiveCard = page.getByTestId('sentinel-directive-flip-card');
    await expect(directiveCard).toBeVisible({ timeout: 15000 });
    await directiveCard.scrollIntoViewIfNeeded();

    const inner3d = directiveCard.locator('.transform-style-3d').first();
    await expect(inner3d).not.toHaveClass(/rotate-y-180/);

    await directiveCard.dblclick({ position: { x: 40, y: 40 } });
    await expect(inner3d).toHaveClass(/rotate-y-180/);
    await expect(directiveCard.getByText('HIPAA Privacy & SSRF Safety Guardrail')).toBeVisible();

    await directiveCard.dblclick({ position: { x: 40, y: 40 } });
    await expect(inner3d).not.toHaveClass(/rotate-y-180/);
  });
});
