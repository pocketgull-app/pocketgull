import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { RoleShiftHandoffShieldComponent } from './role-shift-handoff-shield.component';
import { RoleShiftReadinessService } from '../../services/role-shift-readiness.service';

describe('RoleShiftHandoffShieldComponent Suite', () => {
  let fixture: ComponentFixture<RoleShiftHandoffShieldComponent>;
  let component: RoleShiftHandoffShieldComponent;
  let service: RoleShiftReadinessService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoleShiftHandoffShieldComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(RoleShiftHandoffShieldComponent);
    component = fixture.componentInstance;
    service = TestBed.inject(RoleShiftReadinessService);
    fixture.detectChanges();
  });

  it('1. Renders 4 bedside role tabs and enforces 4-slot adaptive component preview', () => {
    const el = fixture.nativeElement as HTMLElement;
    const tabs = el.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(4);
    expect(el.textContent).toContain('Cross-Role Shift Outcome & Burnout Shield');
    expect(el.textContent).toContain('4-Slot Working Memory Ceiling Enforced');
    expect(el.textContent).toContain('0 HR/RVU surveillance');
  });

  it('2. Switches display components across Nurse, Pharmacist, and Caregiver/EMS when outgoing MD shift is high-risk', () => {
    service.startKss.set(2);
    service.endKss.set(8);
    service.highAcuityOrderCount.set(5);
    fixture.detectChanges();

    // Switch to Pharmacist -> shows ISMP Tall-Man LASA & Decimal Disambiguation Diff Card
    service.selectRole('pharmacist');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('ISMP Tall-Man LASA & Decimal Disambiguation Diff Card');
    expect(el.textContent).toContain('hydrALAZINE vs hydrOXYzine');

    // Switch to Bedside Nurse -> shows High-Contrast Sloan 5:1 Bedside MAR & 203 DPI Thermal Strip
    service.selectRole('nurse');
    fixture.detectChanges();
    expect(el.textContent).toContain('High-Contrast Sloan 5:1 Bedside MAR & 203 DPI Thermal Strip');

    // Switch to Caregiver / EMS -> shows 1-Page Plain-Language Bedside & Home Care Card
    service.selectRole('caregiver_ems');
    fixture.detectChanges();
    expect(el.textContent).toContain('1-Page Plain-Language Bedside & Home Care Card');
  });

  it('3. Arms handoff receipt cleanly when Sign Out Shift & Arm Team Shield is triggered', async () => {
    await component.recordHandoff();
    fixture.detectChanges();
    expect(service.lastHandoffReceipt()).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('shf_');
  });
});
