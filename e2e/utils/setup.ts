import { Page } from '@playwright/test';

/**
 * Polls the backend until it is fully responsive to prevent E2E race conditions on CI.
 */
async function waitForBackendToBeReady() {
  const baseUrl = process.env['BASE_URL'] || 'http://127.0.0.1:4000';
  const url = `${baseUrl}/api/config`;
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch (e) {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  console.warn('⚠️ E2E Setup: Backend API did not become ready in time.');
}

/**
 * Common setup for E2E tests.
 * Mocks out hardware telemetry, config, and prevents Service Worker registration.
 */
export async function setupE2ePage(page: Page, options: { mockClinician?: boolean, mockAI?: boolean } = { mockClinician: true, mockAI: true }) {
  // Wait for the local Express server backend to finish booting and seeding
  await waitForBackendToBeReady();

  page.on('console', async msg => {
    const parts = [];
    for (const arg of msg.args()) {
      try {
        const val = await arg.jsonValue();
        if (val && typeof val === 'object') {
          if (val.message || val.stack) {
            parts.push(`${val.name || 'Error'}: ${val.message}\n${val.stack || ''}`);
          } else {
            parts.push(JSON.stringify(val));
          }
        } else {
          parts.push(val);
        }
      } catch (e) {
        parts.push(arg.toString());
      }
    }
    console.log(`PAGE LOG [${msg.type()}]:`, parts.join(' '));
  });

  page.on('pageerror', err => {
    console.error('PAGE ERROR EXCEPTION:', err.stack || err.message);
  });

  page.on('requestfailed', request => {
    console.error(`REQUEST FAILED: ${request.method()} ${request.url()} - ${request.failure()?.errorText || 'unknown error'}`);
  });

  page.on('response', response => {
    if (response.status() >= 400) {
      console.error(`HTTP ERROR: ${response.request().method()} ${response.url()} status ${response.status()}`);
    }
  });

  // Intercept Firebase Data Connect emulator & cloud requests to prevent 404 / connection errors
  await page.route(/(9399\/v1|firebasedataconnect\.googleapis\.com)/, async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: {} })
    });
  });

  // Intercept config endpoint to return empty API key so splash screen shows Demo Mode
  await page.route('**/api/config', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ apiKey: 'MOCK_E2E_KEY' })
    });
  });

  // Intercept hardware telemetry to prevent 500 error warnings
  await page.route('**/api/hardware/telemetry', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        gpus: [],
        cpuName: 'Mock CPU',
        cpuLoadPercent: 12,
        systemMemoryUsedGb: 4.5,
        systemMemoryTotalGb: 16.0
      })
    });
  });

  // Intercept current patient loci endpoint to avoid 503 sidecar errors
  await page.route('**/api/loci/current_patient', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([])
    });
  });

  // Intercept Python sidecar endpoints to prevent network timeout warnings during E2E tests
  await page.route('**/api/python/**', async route => {
    const url = route.request().url();
    if (url.includes('/health')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ok', latency_ms: 5 })
      });
      return;
    }
    if (url.includes('/risk-score')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          risk_score: 0.15,
          score: 0.15,
          confidence: 0.95,
          risk_level: 'low',
          contributing_factors: ['Normal baseline vitals'],
          risk_factors: ['Normal baseline vitals'],
          note: 'Routine monitoring',
          recommendations: ['Routine monitoring']
        })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'ok', success: true })
    });
  });

  // Intercept POST /api/patients bulk sync to ensure fast, deterministic E2E test execution across all browser engines
  await page.route('**/api/patients', async route => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true })
      });
    } else {
      await route.continue();
    }
  });

  // Intercept Lemonade local inference daemon (port 13305) to avoid ERR_CONNECTION_REFUSED in headless test runs
  await page.route(/http:\/\/(localhost|127\.0\.0\.1):13305\/.*/, async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        object: 'list',
        data: [
          { id: 'gemma-4-local', object: 'model', created: 1710000000, owned_by: 'pocketgull' }
        ]
      })
    });
  });

  // Intercept Google Identity Toolkit project config to prevent invalid test API key 400 warnings
  await page.route(/https:\/\/www\.googleapis\.com\/identitytoolkit\/.*/, async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        projectId: 'gen-lang-client-0540208645',
        authorizedDomains: ['localhost', '127.0.0.1']
      })
    });
  });

  if (options.mockAI) {
    // Intercept AI Metrics endpoint
    await page.route('**/*api/ai/metrics*', async route => {
      console.log('E2E MOCK: Intercepted POST /api/ai/metrics');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ complexity: 5, stability: 5, certainty: 5 })
      });
    });

    // Intercept AI Stream endpoint to return standard test keywords for all lens verification
      await page.route('**/*api/ai/stream*', async route => {
        console.log('E2E MOCK: Intercepted POST /api/ai/stream. Bridging to local Lemonade daemon on port 13305...');
        const req = route.request();
        let reqBody: any = {};
        try {
          reqBody = JSON.parse(req.postData() || '{}');
        } catch (e) {}
        
        const mockFallbackMarkdown = `# Summary Overview\nPatient presents with complex multi-systemic requirements. Mock evaluation complete.\n\n# Functional Protocols\nImplement leaky gut barrier repair, microbiome diversity expansion, and micronutrient optimization.\n\n# Traditional Chinese Medicine\nLiver Qi Stagnation resolving into Wood-Earth dyscrasia. Suggest Xiao Yao San modification.\n\n# Ayurvedic Medicine\nVata-Pitta derangement in the Annavaha Srotas. Recommend cooling Pitta-pacifying diet with Triphala.\n\n# Osteopathic & Biomechanical\nTART changes observed at T4-T8 (sympathetic chain). OMT indicated for myofascial release.\n\n# Environmental Exposomics\nHigh urban PM2.5 exposure detected. Suggest HEPA filtration and heavy metal detoxification support.\n\n# Chronobiology & Glymphatic\nCircadian misalignment. Prescribe morning 10,000 lux phototherapy and strict 10PM sleep hygiene.\n\n# Skeptical Epistemology\nCochrane Risk of Bias suggests low certainty for immediate rapid intervention. Watchful waiting advised.\n\n# Global Health & SDOH\nPRAPARE assessment indicates mild food insecurity. Refer to local community agricultural programs.\n\n# Teledentistry & Systemic Health\nSIBI cross-talk risk identified. Recommend periodontal deep scaling to reduce systemic inflammatory burden.`;

        let localText = "";
        if (!process.env['CI']) {
          try {
            const res = await fetch('http://127.0.0.1:13305/v1/chat/completions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(1500),
              body: JSON.stringify({
                model: 'Llama-3.2-3B-Instruct-GGUF',
                messages: [
                  { role: 'system', content: reqBody.systemInstruction || 'You are an AI.' },
                  { role: 'user', content: reqBody.patientData || reqBody.prompt || 'Generate report.' }
                ],
                temperature: 0.7
              })
            });
            const json = await res.json();
            localText = json.choices?.[0]?.message?.content || mockFallbackMarkdown;
          } catch (e) {
            console.log('E2E MOCK: Lemonade daemon not running or failed. Falling back to mockMarkdown.');
            localText = mockFallbackMarkdown;
          }
        } else {
          localText = mockFallbackMarkdown;
        }
        
        // Wrap the generated text in the heading for the requested lens so the parser finds it!
        const lensHeading = reqBody.lens ? `# ${reqBody.lens}\n` : "";
        const finalContent = lensHeading + localText;
        
        const chunk = {
          candidates: [{
            content: {
              parts: [{
                text: finalContent
              }]
            }
          }]
        };
        
        await route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body: `data: ${JSON.stringify(chunk)}\ndata: [DONE]\n`
        });
      });

    // Intercept AI Changes detection endpoint
    await page.route('**/*api/ai/changes*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ significant: false })
      });
    });

    // Intercept Genkit flow endpoints to prevent 429 quota exhaustion errors in test suites
    await page.route('**/api/genkit/**', async route => {
      console.log('E2E MOCK: Intercepted Genkit flow endpoint');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ result: { text: 'Clinical assessment complete.' } })
      });
    });

    // Intercept all AI Chat endpoints (/start, /message)
    await page.route('**/*api/ai/chat*', async route => {
      const url = route.request().url();
      if (url.includes('/start')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ sessionId: 'mock-session-id' })
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ text: 'This is a mock clinical intelligence response.' })
        });
      }
    });
  }

  // Set local storage flags and disable service workers
  await page.addInitScript((mockClinician) => {
    try {
      window.indexedDB.deleteDatabase('PocketGullDB');
      window.indexedDB.deleteDatabase('pocket-gull-cache');
    } catch (e) {}

    // Mock API key so the Voice Assistant doesn't abort initialization
    (window as any).GEMINI_API_KEY = 'mock-api-key';

    try {
      window.localStorage.setItem('pg_tour_seen', '1');
      window.localStorage.setItem('pg_data_consent_v1', 'true');
      window.sessionStorage.setItem('pg_session_onboarded', '1');
      if (mockClinician) {
        window.localStorage.setItem('pg_mock_clinician', '1');
      }
    } catch (e) {}

    // Disable service worker during tests so Playwright can intercept API requests reliably
    try {
      const mockRegistration = {
        active: null,
        installing: null,
        waiting: null,
        scope: '/',
        update: () => Promise.resolve(),
        unregister: () => Promise.resolve(true),
        addEventListener: () => {},
        removeEventListener: () => {}
      };
      const mockSW = {
        register: () => Promise.resolve(mockRegistration as any),
        addEventListener: () => {},
        removeEventListener: () => {},
        getRegistration: () => Promise.resolve(mockRegistration as any),
        getRegistrations: () => Promise.resolve([mockRegistration as any]),
        controller: null,
        ready: Promise.resolve(mockRegistration as any)
      };
      Object.defineProperty(navigator, 'serviceWorker', {
        get() { return mockSW; },
        configurable: true
      });
    } catch (e) {
      console.error('Failed to disable service worker:', e);
    }
  }, options.mockClinician);
}

/** Shared login + demo mode entry flow for all E2E tests */
export async function enterDemoMode(page: Page) {
  const existingViewport = page.viewportSize();
  if (!existingViewport) {
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await page.goto('/');

  const startTime = Date.now();
  while (Date.now() - startTime < 30000) {
    // Dismiss consent modal if it overlays the screen
    const consentBtn = page.locator('button', { hasText: /I Understand — Continue/i }).first();
    if (await consentBtn.isVisible().catch(() => false)) {
      await consentBtn.click().catch(() => {});
      await page.waitForTimeout(300).catch(() => {});
    }

    // 0. If splash screen is no longer visible, app is unlocked!
    const splashMain = page.locator('.secure-splash-main');
    const isSplashVisible = await splashMain.isVisible().catch(() => false);
    if (!isSplashVisible) {
      break;
    }

    // 1. Enter Suite / Enter Clinical Suite button
    const enterSuiteBtn = page.locator('button', { hasText: /Initialize System/i }).first();
      const apiKeyInput = page.locator('input[name="apiKey"]');
      if (await apiKeyInput.isVisible().catch(() => false)) {
        await apiKeyInput.fill('MOCK_E2E_KEY');
      }
    if (await enterSuiteBtn.isVisible().catch(() => false)) {
      await enterSuiteBtn.click().catch(() => {});
      await page.waitForTimeout(500).catch(() => {});
      continue;
    }

    // 2. Demo Mode button
    const demoBtn = page.locator('button', { hasText: 'Demo Mode' });
    if (await demoBtn.isVisible().catch(() => false)) {
      await demoBtn.click().catch(() => {});
      await page.waitForTimeout(500).catch(() => {});
      continue;
    }

    // 3. Skip KSS button
    const skipBtn = page.locator('button', { hasText: 'Skip' });
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click().catch(() => {});
      await page.waitForTimeout(500).catch(() => {});
      continue;
    }

    // 4. Ethics pledge checkbox & Accept button
    const pledgeCheckbox = page.locator('#pledge-accepted, input[type="checkbox"]').first();
    if (await pledgeCheckbox.isVisible().catch(() => false)) {
      if (!(await pledgeCheckbox.isChecked().catch(() => false))) {
        await pledgeCheckbox.check().catch(() => {});
      }
    }

    const acceptBtn = page.locator('button', { hasText: 'Accept & Enter System' });
    if (await acceptBtn.isVisible().catch(() => false)) {
      await acceptBtn.click().catch(() => {});
      await page.waitForTimeout(500).catch(() => {});
      continue;
    }

    await page.waitForTimeout(300).catch(() => {});
  }

  // Final wait for splash screen to disappear and hydrate viewport @defer blocks
  await page.locator('.secure-splash-main').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  
  // Secondary check for consent modal after splash detachment
  const consentBtnAfter = page.locator('button', { hasText: /I Understand — Continue/i }).first();
  if (await consentBtnAfter.isVisible().catch(() => false)) {
    await consentBtnAfter.click().catch(() => {});
    await page.waitForTimeout(300).catch(() => {});
  }

  await page.evaluate(() => window.scrollTo(0, 600)).catch(() => {});
}

/** Shared patient selection helper for all E2E specs with WHO/NIH demographic archetype mapping */
export async function selectPatientByName(page: Page, name: string) {
  // Map legacy names to HIPAA Safe Harbor WHO/NIH demographic archetypes
  const archetypeAliasMap: Record<string, string> = {
    'Sarah Jenkins': 'Homo Sapiens (Female, Asthma',
    'Alexander Vance': 'Homo Sapiens (Male, Metabolic',
    'Robert Davis': 'Homo Sapiens (Male, Metabolic',
    'Diane Vance': 'Homo Sapiens (Female, Musculoskeletal',
    'Marcus Aurelius Chen': 'Homo Sapiens (Male, Cardiovascular',
    'Arthur Pendelton': 'Homo Sapiens (Male, Cognitive',
    'Chloe Bennett': 'Homo Sapiens (Female, Autoimmune',
    'Devon Brooks': 'Homo Sapiens (Male, Gastrointestinal',
    'Maya Patel': 'Homo Sapiens (Female, Endocrine',
    'James Wilson': 'Homo Sapiens (Male, Renal',
    'The PocketGull Project Authors': 'Homo Sapiens (Male, Cardiovascular',
  };
  const targetName = archetypeAliasMap[name] || name;

  const dropdownBtn = page.locator('app-patient-dropdown pocket-gull-button button, app-patient-dropdown button').first();
  const attached = await dropdownBtn
    .waitFor({ state: 'attached', timeout: 8000 })
    .then(() => true)
    .catch(() => false);
  if (attached) {
    await dropdownBtn.evaluate((el: HTMLElement) => el.click()).catch(async () => {
      await dropdownBtn.click({ force: true, timeout: 2500 }).catch(() => {});
    });
    await page.waitForTimeout(400);

    const clickMatchingNameInDom = async (needle: string): Promise<boolean> => {
      return page
        .evaluate((q) => {
          const buttons = Array.from(
            document.querySelectorAll('app-patient-dropdown [data-testid^="patient-option-"]')
          ) as HTMLElement[];
          const match = buttons.find((b) => (b.textContent || '').toLowerCase().includes(q.toLowerCase()));
          if (match) {
            match.scrollIntoView({ block: 'nearest' });
            match.click();
            return true;
          }
          return false;
        }, needle)
        .catch(() => false);
    };

    if (await clickMatchingNameInDom(targetName)) {
      await page.waitForTimeout(400);
      return;
    }

    const searchInput = page.locator('app-patient-dropdown input[placeholder*="Search"]').first();
    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.fill(targetName, { timeout: 2500 }).catch(() => {});
      await searchInput.dispatchEvent('input').catch(() => {});
      await page.waitForTimeout(300);
      if (await clickMatchingNameInDom(targetName)) {
        await page.waitForTimeout(400);
        return;
      }
      // Clear search to restore full patient list before fallback
      await searchInput.fill('', { timeout: 2500 }).catch(() => {});
      await searchInput.dispatchEvent('input').catch(() => {});
      await page.waitForTimeout(200);
    }

    // Fallback: select first active patient from roster (never click action buttons in footer)
    const clickedFirst = await page
      .evaluate(() => {
        const firstBtn = document.querySelector(
          'app-patient-dropdown [data-testid^="patient-option-"]'
        ) as HTMLElement | null;
        if (firstBtn) {
          firstBtn.click();
          return true;
        }
        return false;
      })
      .catch(() => false);
    if (!clickedFirst) {
      await page.keyboard.press('Escape').catch(() => {});
    }
    await page.waitForTimeout(400);
  }
}

/**
 * On mobile viewports (<768px), switches the active pane to the Analysis tab
 * so app-analysis-container and app-analysis-report are unhidden.
 */
export async function ensureAnalysisVisible(page: Page) {
  const mobileAnalysisTab = page.getByTestId('mobile-tab-analysis');
  if (await mobileAnalysisTab.isVisible({ timeout: 1500 }).catch(() => false)) {
    await mobileAnalysisTab.click({ force: true });
    await page.waitForTimeout(400);
  }
}

/**
 * Ensures the Analysis pane is visible (on mobile) and switches from SMoE
 * Top-k sparse lens routing to the full 8-lens [DENSE] tab bar so all
 * `tab-*` testids are mounted and clickable.
 */
export async function ensureDenseLensView(page: Page) {
  await ensureAnalysisVisible(page);
  const denseBtn = page.locator('button[title="Switch to full 8-lens dense view"], button:has-text("[DENSE]")').first();
  if (await denseBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
    await denseBtn.scrollIntoViewIfNeeded().catch(() => {});
    await denseBtn.dispatchEvent('click');
    await page.waitForTimeout(400);
  }
}

/** Shared patient selection helper by explicit patient ID */
export async function selectPatientById(page: Page, patientId: string) {
  // Dismiss any lingering modals, popovers, or backdrops that could block header interaction
  await page.evaluate(() => {
    const closeResearchBtn = document.querySelector('button[aria-label="Close Evidence Drawer"]') as HTMLElement | null;
    if (closeResearchBtn && closeResearchBtn.offsetParent !== null) {
      closeResearchBtn.click();
    }
    const modalCloseBtn = document.querySelector(
      '.print-medical-chart button[aria-label="Close"]'
    ) as HTMLElement | null;
    if (modalCloseBtn) {
      modalCloseBtn.click();
    }
  }).catch(() => {});
  await page.waitForTimeout(150);

  // Try direct Angular component invocation if available (dev builds)
  const switchedViaNg = await page.evaluate((pid) => {
    const dropdownEl = document.querySelector('app-patient-dropdown') as any;
    if (dropdownEl && (window as any).ng?.getComponent) {
      const comp = (window as any).ng.getComponent(dropdownEl);
      if (comp && typeof comp.selectPatient === 'function') {
        comp.selectPatient(pid);
        return true;
      }
    }
    return false;
  }, patientId).catch(() => false);

  if (switchedViaNg) {
    await page.waitForTimeout(400);
    return;
  }

  const dropdownBtn = page.locator('app-patient-dropdown pocket-gull-button button, app-patient-dropdown button').first();
  const isDropdownAttached = await dropdownBtn
    .waitFor({ state: 'attached', timeout: 8000 })
    .then(() => true)
    .catch(() => false);
  if (!isDropdownAttached) {
    console.error(`[selectPatientById] app-patient-dropdown button not attached for patientId: ${patientId}`);
    return;
  }

  // Open dropdown deterministically via DOM click so hidden/scrolled states never inherit test timeout
  const ensureMenuOpen = async () => {
    const openAlready = await page
      .locator('app-patient-dropdown [data-testid^="patient-option-"]')
      .first()
      .isVisible()
      .catch(() => false);
    if (!openAlready) {
      await dropdownBtn.evaluate((el: HTMLElement) => el.click()).catch(async () => {
        await dropdownBtn.click({ force: true, timeout: 2500 }).catch(() => {});
      });
      await page.waitForTimeout(300);
    }
  };

  await ensureMenuOpen();

  const clickPatientOptionInDom = async (): Promise<boolean> => {
    return page
      .evaluate((pid) => {
        const btn = document.querySelector(`[data-testid="patient-option-${pid}"]`) as HTMLElement | null;
        if (btn) {
          btn.scrollIntoView({ block: 'nearest' });
          btn.click();
          return true;
        }
        return false;
      }, patientId)
      .catch(() => false);
  };

  if (await clickPatientOptionInDom()) {
    await page.waitForTimeout(400);
    return;
  }

  // Re-open and filter via search input if option was filtered out or virtualized
  await ensureMenuOpen();
  const searchInput = page.locator('app-patient-dropdown input[placeholder*="Search"]').first();
  if (await searchInput.isVisible().catch(() => false)) {
    await searchInput.fill(patientId, { timeout: 2500 }).catch(() => {});
    await searchInput.dispatchEvent('input').catch(() => {});
    await page.waitForTimeout(300);

    if (await clickPatientOptionInDom()) {
      await page.waitForTimeout(400);
      return;
    }

    // Clear search filter
    await searchInput.fill('', { timeout: 2500 }).catch(() => {});
    await searchInput.dispatchEvent('input').catch(() => {});
    await page.waitForTimeout(200);
  }

  console.error(`[selectPatientById] FAILED to locate option for patientId: ${patientId}`);
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(250);
}











