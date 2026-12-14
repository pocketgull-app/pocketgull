import '@angular/compiler';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { RoleShiftReadinessService, WM_SLOT_MAX } from './role-shift-readiness.service';

describe('RoleShiftReadinessService — Cross-Role Shift Outcome & Burnout Shield Suite', () => {
  let service: RoleShiftReadinessService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [RoleShiftReadinessService]
    });
    service = TestBed.inject(RoleShiftReadinessService);
  });

  it('1. Enforces Oakley 4-slot working memory ceiling across all 4 bedside roles', () => {
    const profiles = service.allRoleProfiles();
    for (const role of ['physician', 'nurse', 'pharmacist', 'caregiver_ems'] as const) {
      expect(profiles[role].maxWorkingMemorySlots).toBe(WM_SLOT_MAX);
      expect(profiles[role].activeSafeguards.length).toBe(4);
      expect(profiles[role].adaptivePreviewItems.length).toBe(4);
    }
  });

  it('2. Outgoing high-risk physician shift elevates downstream Nurse MAR and Pharmacist LASA/decimal shields', () => {
    service.startKss.set(3);
    service.shiftHours.set(12);
    service.endKss.set(2);
    expect(service.outgoingDoctorStrain()).toBe('clear');

    service.endKss.set(5);
    expect(service.outgoingDoctorStrain()).toBe('caution');

    service.startKss.set(2);
    service.endKss.set(8);
    service.shiftHours.set(12.5);
    service.highAcuityOrderCount.set(6);

    expect(service.outgoingDoctorStrain()).toBe('high-risk');
    expect(service.kssDelta()).toBe(6);

    const profiles = service.allRoleProfiles();
    // Physician collapses to 4-slot SBAR & requires dual-confirm on high-alert orders
    expect(profiles.physician.flags.collapseTo4SlotSbar).toBe(true);
    expect(profiles.physician.flags.requireHighAlertOrderDoubleConfirm).toBe(true);

    // Bedside Nurse activates Sloan 5:1 high-contrast MAR & mutes non-STAT popups
    expect(profiles.nurse.crossRoleShieldActive).toBe(true);
    expect(profiles.nurse.flags.highContrastSloanMarMode).toBe(true);
    expect(profiles.nurse.flags.muteNonStatAdvisoryBanners).toBe(true);
    expect(profiles.nurse.flags.highlightLateShiftOrdersForDoubleCheck).toBe(true);

    // Clinical Pharmacist activates ISMP Tall-Man LASA & trailing-zero decimal diff on late-shift orders
    expect(profiles.pharmacist.crossRoleShieldActive).toBe(true);
    expect(profiles.pharmacist.flags.expandIsmpTallManAndDecimalGuard).toBe(true);
    expect(profiles.pharmacist.flags.highlightLateShiftOrdersForDoubleCheck).toBe(true);

    // Caregiver / EMS always receives 1-page plain-language card without 10D specialist overload
    expect(profiles.caregiver_ems.flags.showOnePagePlainLanguageCard).toBe(true);
  });

  it('3. Quiet Workshop Non-Punitive & Zero-PHI Invariant blocks RVU/HR leaderboard or patient identifier keys', async () => {
    expect(() =>
      service.assertNonPunitiveAndZeroPhi({ rvuTarget: 55 })
    ).toThrow(/Quiet Workshop Invariant Violation/);

    expect(() =>
      service.assertNonPunitiveAndZeroPhi({ employeeScorecard: 'bottom-quartile' })
    ).toThrow(/Quiet Workshop Invariant Violation/);

    expect(() =>
      service.assertNonPunitiveAndZeroPhi({ mrn: '123456' })
    ).toThrow(/Zero-PHI Invariant Violation/);

    await expect(
      service.submitNonPunitiveHandoff({ leaderboardScore: 10 })
    ).rejects.toThrow(/Quiet Workshop Invariant Violation/);
  });

  it('4. Syncs phase progression from 12-hour DoctorShiftSimulator and produces CSPRNG handoff receipt offline', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Offline'));
    try {
      service.syncFromSimulatorPhase({
        phaseIndex: 4,
        totalPhases: 5,
        cumulativePatients: 28,
        cumulativeHoursSaved: 2.4
      });
      expect(service.endKss()).toBe(8);
      expect(service.shiftHours()).toBe(12);
      expect(service.pajamaMinutesAvoided()).toBe(144);

      const receipt = await service.submitNonPunitiveHandoff();
      expect(receipt.handoffId).toMatch(/^shf_[0-9a-f]{16}$/);
      expect(receipt.nonPunitivePolicy).toBe('ui-safety-scaffolding-only');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
