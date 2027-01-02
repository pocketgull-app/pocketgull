// SPDX-License-Identifier: Apache-2.0
import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SalutogenicLongevityCardComponent } from './salutogenic-longevity-card.component';
import { DeprescribingDepuratorService } from '../../services/deprescribing-depurator.service';
import { ICareTaskItem, IPatient } from '../../services/patient.types';
import { p012 } from '../../mock-patients/p012';
import { p013 } from '../../mock-patients/p013';

describe('SalutogenicLongevityCardComponent', () => {
  const createComponent = (patient: IPatient | null) => {
    TestBed.configureTestingModule({
      providers: [DeprescribingDepuratorService],
    });
    const comp = TestBed.runInInjectionContext(() => new SalutogenicLongevityCardComponent());
    Object.defineProperty(comp, 'patient', { value: signal(patient) });
    return comp;
  };

  it('renders 4 Antonovsky GRR slots and flags CYP2D6 interaction on p012', () => {
    const comp = createComponent(p012);
    const snap = comp.snapshot();

    expect(snap.reserves.length).toBe(4);
    expect(snap.deprescribingPrompts.some((p) => p.category === 'cyp450')).toBe(true);
    expect(snap.lowEnergyDayFloor.length).toBe(3);
  });

  it('emits a clinician medication-review task and marks prompt scheduled', () => {
    const comp = createComponent(p012);
    const prompt = comp.snapshot().deprescribingPrompts[0];
    const emitted: ICareTaskItem[] = [];
    comp.scheduleReview.subscribe((t) => emitted.push(t));

    expect(comp.isPromptScheduled(prompt.id)).toBe(false);
    comp.onScheduleReview(prompt);

    expect(emitted.length).toBe(1);
    expect(emitted[0].category).toBe('medication-review');
    expect(emitted[0].status).toBe('pending-review');
    expect(comp.isPromptScheduled(prompt.id)).toBe(true);
  });

  it('reports zero deprescribing prompts on a lean regimen (p013)', () => {
    const comp = createComponent(p013);
    expect(comp.snapshot().deprescribingPrompts.length).toBe(0);
    expect(comp.statusLabel('strong')).toBe('Strong');
    expect(comp.statusLabel('priority')).toBe('Priority');
  });
});
