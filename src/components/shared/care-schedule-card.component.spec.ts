import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CareScheduleCardComponent } from './care-schedule-card.component';
import { ICareTaskItem } from '../../services/patient.types';
import { p012 } from '../../mock-patients/p012';
import { p013 } from '../../mock-patients/p013';
import { p014 } from '../../mock-patients/p014';

describe('CareScheduleCardComponent', () => {
  const sampleTasks: ICareTaskItem[] = [
    {
      id: 't1',
      title: 'Review Tamoxifen + Paroxetine',
      category: 'medication-review',
      owner: 'clinician',
      dueDate: '2026-10-28',
      cadence: 'once',
      status: 'overdue',
      targetMetric: 'Endoxifen-safe regimen'
    },
    {
      id: 't2',
      title: 'Warm hydration 3 L/day',
      category: 'self-care',
      owner: 'patient',
      dueDate: '2026-12-30',
      cadence: 'daily',
      status: 'scheduled'
    },
    {
      id: 't3',
      title: 'Baseline mammogram',
      category: 'imaging',
      owner: 'clinician',
      dueDate: '2026-09-28',
      cadence: 'annual',
      status: 'completed'
    },
    {
      id: 't4',
      title: 'BCR-ABL1 PCR review',
      category: 'lab',
      owner: 'clinician',
      dueDate: '2027-01-29',
      cadence: 'quarterly',
      status: 'pending-review'
    }
  ];

  const createComponent = (tasks: ICareTaskItem[]) => {
    TestBed.configureTestingModule({});
    const comp = TestBed.runInInjectionContext(() => new CareScheduleCardComponent());
    Object.defineProperty(comp, 'tasks', { value: signal(tasks) });
    return comp;
  };

  it('sorts overdue and pending-review items first and computes summary counts', () => {
    const comp = createComponent(sampleTasks);

    expect(comp.overdueCount()).toBe(1);
    expect(comp.completedCount()).toBe(1);
    expect(comp.filteredTasks().map((t) => t.id)).toEqual(['t1', 't4', 't2', 't3']);
  });

  it('filters by owner and attention status', () => {
    const comp = createComponent(sampleTasks);

    comp.activeFilter.set('attention');
    expect(comp.filteredTasks().map((t) => t.id)).toEqual(['t1', 't4']);

    comp.activeFilter.set('patient');
    expect(comp.filteredTasks().map((t) => t.id)).toEqual(['t2']);

    comp.activeFilter.set('clinician');
    expect(comp.filteredTasks().map((t) => t.id)).toEqual(['t1', 't4', 't3']);
  });

  it('emits task id when toggling completion', () => {
    const comp = createComponent(sampleTasks);
    const emitted: string[] = [];
    comp.toggleTask.subscribe((id) => emitted.push(id));

    comp.toggleTask.emit('t1');
    expect(emitted).toEqual(['t1']);
    expect(comp.formatStatus('pending-review')).toBe('Pending Review');
  });

  it('provides valid care schedules on p012, p013, and p014 archetypes', () => {
    expect((p012.careSchedule ?? []).length).toBeGreaterThanOrEqual(4);
    expect((p013.careSchedule ?? []).length).toBeGreaterThanOrEqual(4);
    expect((p014.careSchedule ?? []).length).toBeGreaterThanOrEqual(4);
    expect((p012.careSchedule ?? []).some((t) => Boolean(t.lowEnergyFloor))).toBe(true);
    expect((p013.careSchedule ?? []).some((t) => Boolean(t.lowEnergyFloor))).toBe(true);
    expect((p014.careSchedule ?? []).some((t) => Boolean(t.lowEnergyFloor))).toBe(true);
  });

  it('tracks openTaskCount for calendar export', () => {
    const tasksSig = signal<ICareTaskItem[]>(sampleTasks);
    const comp = createComponent(sampleTasks);
    Object.defineProperty(comp, 'tasks', { value: tasksSig });
    expect(comp.openTaskCount()).toBe(3);

    tasksSig.set(sampleTasks.map((t) => ({ ...t, status: 'completed' })));
    expect(comp.openTaskCount()).toBe(0);
  });
});
