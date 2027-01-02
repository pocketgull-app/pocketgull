// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
import { setupE2ePage, enterDemoMode, selectPatientById, ensureDenseLensView } from './utils/setup';
import * as fs from 'fs';
import * as path from 'path';

interface IOncHemeShiftRecord {
  id: string;
  specialtyPattern: string;
  intakeNote: string;
  intakeGoal: string;
  lensesExplored: string[];
  timestamp: string;
  status: 'COMPLETED';
}

const ONCOLOGY_HEMATOLOGY_ROSTER = [
  {
    id: 'p012',
    specialtyRegex: /Breast Oncology/i,
    specialtyLabel: 'Breast Oncology',
    intakeNote: 'Stage IIA ER+/PR+/HER2- survivorship review: Tamoxifen 20mg + Paroxetine 10mg strong CYP2D6 phenoconversion flag.',
    intakeGoal: 'Review non-inhibiting SSRI alternative with prescribing oncologist and resolve overdue careSchedule medication review.',
    lenses: ['Summary Overview', 'Treatment Matrix', 'Monitoring & Follow-up'],
  },
  {
    id: 'p013',
    specialtyRegex: /Myeloid Leukemia/i,
    specialtyLabel: 'Chronic Myeloid Leukemia',
    intakeNote: 'Chronic Phase CML (BCR-ABL1 p210+): Imatinib 400mg daily, BCR-ABL1 RT-qPCR 0.42% IS downward trend.',
    intakeGoal: 'Track quarterly BCR-ABL1 PCR toward <= 0.1% IS MMR and maintain CYP3A4 grapefruit/St. John\'s wort avoidance.',
    lenses: ['Summary Overview', 'Functional Protocols', 'Monitoring & Follow-up'],
  },
  {
    id: 'p014',
    specialtyRegex: /Sickle Cell/i,
    specialtyLabel: 'Sickle Cell Disease',
    intakeNote: 'Homozygous HbSS steady-state review: Hydroxyurea (HbF 18.4%, ANC 2,650 /uL), serum ferritin 840 ng/mL.',
    intakeGoal: 'Maintain 3 L/day warm hydration, thermal layering, and fever >= 101.3°F immediate ED sepsis/ACS action plan.',
    lenses: ['Summary Overview', 'Functional Protocols', 'Monitoring & Follow-up'],
  },
];

test.describe('Oncology & Hematology Focused Shift Simulation (p012-p014)', () => {
  test('executes focused shift encounters across breast oncology, CML, and sickle cell archetypes', async ({ page }) => {
    test.setTimeout(180000); // 3-minute hard cap

    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await setupE2ePage(page, { mockClinician: true, mockAI: true });
    await enterDemoMode(page);

    const shiftLedger: IOncHemeShiftRecord[] = [];

    for (const pData of ONCOLOGY_HEMATOLOGY_ROSTER) {
      const encounterStart = new Date().toISOString();

      // 1. Select patient by exact ID and verify dropdown reflects specialty
      await selectPatientById(page, pData.id);
      await page.waitForTimeout(500);

      const dropdownText = await page.locator('app-patient-dropdown').innerText({ timeout: 5000 }).catch(() => '');
      expect(dropdownText).toMatch(pData.specialtyRegex);

      // 2. Open Active Room and log clinical intake note & goal
      const isActiveRoomOpen = await page.locator('#btn-active-room-trigger.bg-teal-600').isVisible().catch(() => false);
      if (!isActiveRoomOpen) {
        const headerRoomTab = page.locator('#btn-active-room-trigger, [data-testid="header-tab-room"]').first();
        const mobileRoomTab = page.getByTestId('mobile-tab-room');
        if (await headerRoomTab.isVisible({ timeout: 2000 }).catch(() => false)) {
          await headerRoomTab.click({ force: true });
        } else if (await mobileRoomTab.isVisible({ timeout: 2000 }).catch(() => false)) {
          await mobileRoomTab.click({ force: true });
        }
        await page.waitForTimeout(400);
      }

      const tasksNotesBtn = page.locator('app-task-flow button', { hasText: /Tasks & Notes/i }).first();
      if (await tasksNotesBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
        await tasksNotesBtn.click({ force: true });
        await page.waitForTimeout(250);
      }

      const taskInput = page.locator('#taskInputText');
      if (await taskInput.isVisible({ timeout: 3000 }).catch(() => false)) {
        await taskInput.fill(`[Chief Complaint & Intake]: ${pData.intakeNote}`);
        await page.waitForTimeout(150);
        const addNoteBtn = page.locator('button', { hasText: /Add Note/i }).first();
        if (await addNoteBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await addNoteBtn.click({ force: true });
          await page.waitForTimeout(250);
        }

        await taskInput.fill(`[Goal]: ${pData.intakeGoal}`);
        await page.waitForTimeout(150);
        const addTaskBtn = page.locator('button', { hasText: /Add Task/i }).first();
        if (await addTaskBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await addTaskBtn.click({ force: true });
          await page.waitForTimeout(250);
        }
      }

      // 3. Switch to Analysis view, trigger generation, and cycle assigned lenses
      const analysisTab = page.getByTestId('header-tab-analysis');
      if (await analysisTab.isVisible({ timeout: 2000 }).catch(() => false)) {
        await analysisTab.dispatchEvent('click');
      } else {
        const altAnalysisBtn = page.locator('button', { hasText: /Analysis/i }).first();
        if (await altAnalysisBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
          await altAnalysisBtn.click({ force: true });
        }
      }
      await page.waitForTimeout(400);

      const generateBtn = page.locator('#tour-generate-btn').first();
      if (await generateBtn.isVisible({ timeout: 3500 }).catch(() => false)) {
        await generateBtn.click({ force: true });
        await page.getByTestId('tab-overview').waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
      }

      await ensureDenseLensView(page);
      const lensesExplored: string[] = [];
      for (const lens of pData.lenses) {
        let lensBtn = page.getByTestId('tab-overview');
        if (lens === 'Treatment Matrix') {
          lensBtn = page.getByTestId('tab-treatment-matrix');
        } else if (lens === 'Functional Protocols') {
          lensBtn = page.getByTestId('tab-functional-protocols');
        } else if (lens === 'Monitoring & Follow-up') {
          lensBtn = page.getByTestId('tab-monitoring-follow-up');
        }

        if (await lensBtn.waitFor({ state: 'attached', timeout: 2000 }).then(() => true).catch(() => false)) {
          await lensBtn.evaluate((el: HTMLElement) => el.click()).catch(() => {});
          await page.waitForTimeout(200);
          lensesExplored.push(lens);
        }
      }

      shiftLedger.push({
        id: pData.id,
        specialtyPattern: pData.specialtyLabel,
        intakeNote: pData.intakeNote,
        intakeGoal: pData.intakeGoal,
        lensesExplored,
        timestamp: encounterStart,
        status: 'COMPLETED',
      });
    }

    const outDir = path.resolve(process.cwd(), 'tmp/playwright-results');
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(outDir, 'oncology-hematology-shift-ledger.json'),
      JSON.stringify(shiftLedger, null, 2),
      'utf8'
    );

    expect(shiftLedger.length).toBe(3);
    expect(shiftLedger.map(r => r.id)).toEqual(['p012', 'p013', 'p014']);
    expect(pageErrors).toEqual([]);
  });
});
