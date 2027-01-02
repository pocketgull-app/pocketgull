// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  buildCareScheduleIcs,
  buildDeprescribingReviewTask,
  buildScreeningCareTask,
  computeSalutogenicLongevity,
} from './salutogenic-longevity.utils';
import { DeprescribingDepuratorService } from './deprescribing-depurator.service';
import { ICareTaskItem, IPatient } from './patient.types';
import { p012 } from '../mock-patients/p012';
import { p013 } from '../mock-patients/p013';
import { p014 } from '../mock-patients/p014';

describe('salutogenic-longevity.utils', () => {
  const depurator = new DeprescribingDepuratorService();

  it('builds valid RFC 5545 .ics output, skips completed tasks, escapes delimiters, and excludes ePHI', () => {
    const tasks: ICareTaskItem[] = [
      {
        id: 't_open_1',
        title: 'ApoB, Lipid; Baseline Check',
        category: 'lab',
        owner: 'clinician',
        dueDate: '2027-02-15',
        cadence: 'annual',
        status: 'scheduled',
        targetMetric: 'ApoB < 80 mg/dL',
        lowEnergyFloor: 'Send one portal message to book the lab.',
      },
      {
        id: 't_done',
        title: 'Already Completed Visit',
        category: 'visit',
        owner: 'clinician',
        dueDate: '2026-11-01',
        cadence: 'once',
        status: 'completed',
      },
    ];

    const ics = buildCareScheduleIcs(tasks);
    expect(ics).toContain('\r\n');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('PRODID:-//PocketGull LLC//CareSchedule//EN');
    expect(ics).toContain('UID:t_open_1@pocketgull.app');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270215');
    expect(ics).toContain('DTEND;VALUE=DATE:20270216');
    expect(ics).toContain('SUMMARY:ApoB\\, Lipid\\; Baseline Check');
    expect(ics).toContain('Low-energy floor: Send one portal message');
    expect(ics).toContain('FDA 520(o)');
    expect(ics).not.toContain('Already Completed Visit');
    expect(ics).not.toContain('Homo Sapiens');
  });

  it('converts screening items into deterministic careSchedule tasks 30 days ahead', () => {
    const task = buildScreeningCareTask(
      {
        name: 'Fasting Lipid Panel + Apolipoprotein B (ApoB)',
        frequency: 'Annual',
        goldStandard: 'Automated immunoassay for ApoB',
        rationale: 'Measures atherogenic particle burden.',
      },
      'Age 30-35',
      new Date(Date.UTC(2027, 0, 1))
    );

    expect(task.id).toBe('cs_screen_fasting_lipid_panel_apolipoprotein_b_apo');
    expect(task.category).toBe('lab');
    expect(task.cadence).toBe('annual');
    expect(task.dueDate).toBe('2027-01-31');
    expect(task.status).toBe('scheduled');
    expect(task.lowEnergyFloor).toBeTruthy();
    expect(task.fhirResourceType).toBe('Appointment');
  });

  it('detects CYP2D6 phenoconversion and 4 GRR slots on p012, plus clean floors on p013 and p014', () => {
    const p12Audit = depurator.analyzeMedicationList(
      (p012.medications ?? []).map((m) => `${m.name} ${m.value}`),
      p012.age
    );
    const snap12 = computeSalutogenicLongevity(p012, p12Audit);

    expect(snap12.reserves.length).toBe(4);
    expect(snap12.reserves.map((r) => r.id)).toEqual([
      'physical',
      'recovery',
      'social-access',
      'regimen-simplicity',
    ]);
    expect(snap12.deprescribingPrompts.some((p) => p.category === 'cyp450')).toBe(true);
    expect(snap12.lowEnergyDayFloor.length).toBe(3);

    const snap13 = computeSalutogenicLongevity(p013);
    expect(snap13.reserves.length).toBe(4);
    expect(snap13.lowEnergyDayFloor.length).toBe(3);

    const snap14 = computeSalutogenicLongevity(p014);
    expect(snap14.reserves.length).toBe(4);
    expect(snap14.lowEnergyDayFloor.length).toBe(3);
  });

  it('surfaces STOPP alerts, prescribing cascades, and ACB score >= 3 from DeprescribingDepuratorService', () => {
    const elder: IPatient = {
      id: 'p_elder_test',
      name: 'Synthetic Elder Archetype',
      age: 76,
      gender: 'Female',
      lastVisit: '2027.01.01',
      preexistingConditions: ['Insomnia'],
      patientGoals: 'Simplify daily regimen.',
      vitals: { bp: '146/84', hr: '72', temp: '98.1°F', spO2: '97%', weight: '140 lbs', height: "5'4\"" },
      medications: [
        { id: '1', name: 'Amlodipine', value: '10mg daily' },
        { id: '2', name: 'Furosemide', value: '20mg daily' },
        { id: '3', name: 'Oxybutynin', value: '5mg daily' },
        { id: '4', name: 'Omeprazole', value: '20mg daily' },
      ],
      issues: {},
      history: [],
      bookmarks: [],
    };

    const audit = depurator.analyzeMedicationList(
      (elder.medications ?? []).map((m) => `${m.name} ${m.value}`),
      elder.age
    );
    const snap = computeSalutogenicLongevity(elder, audit);

    expect(snap.anticholinergicBurdenScore).toBeGreaterThanOrEqual(3);
    expect(snap.deprescribingPrompts.some((p) => p.category === 'cascade')).toBe(true);
    expect(snap.deprescribingPrompts.some((p) => p.category === 'stopp')).toBe(true);
    expect(snap.deprescribingPrompts.some((p) => p.category === 'anticholinergic')).toBe(true);

    const reviewTask = buildDeprescribingReviewTask(snap.deprescribingPrompts[0], new Date(Date.UTC(2027, 0, 1)));
    expect(reviewTask.category).toBe('medication-review');
    expect(reviewTask.status).toBe('pending-review');
    expect(reviewTask.dueDate).toBe('2027-01-08');
  });
});
