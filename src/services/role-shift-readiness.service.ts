import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CircadianSleepinessService, KssScore, PassScore } from './circadian-sleepiness.service';
import { ClinicalRolePathway, RolePathwayDocsService } from './role-pathway-docs.service';

export const WM_SLOT_MAX = 4 as const;

export type CareTeamShiftRole = 'physician' | 'nurse' | 'pharmacist' | 'caregiver_ems';
export type ShiftStrainTier = 'clear' | 'caution' | 'high-risk';

export interface IRoleComponentDisplayProfile {
  role: CareTeamShiftRole;
  roleLabel: string;
  roleIcon: string;
  primaryMeasureName: string;
  primaryMeasureValueLabel: string;
  strainTier: ShiftStrainTier;
  crossRoleShieldActive: boolean;
  maxWorkingMemorySlots: 4;
  activeSafeguards: [string, string, string, string];
  adaptivePreviewHeadline: string;
  adaptivePreviewItems: [string, string, string, string];
  flags: {
    collapseTo4SlotSbar: boolean;
    requireHighAlertOrderDoubleConfirm: boolean;
    highContrastSloanMarMode: boolean;
    thermal203DpiLabelReady: boolean;
    muteNonStatAdvisoryBanners: boolean;
    expandIsmpTallManAndDecimalGuard: boolean;
    highlightLateShiftOrdersForDoubleCheck: boolean;
    showOnePagePlainLanguageCard: boolean;
  };
}

export interface IClientShiftHandoffReceipt {
  handoffId: string;
  timestampIso: string;
  outgoingStrainTier: ShiftStrainTier;
  kssDelta: number;
  syncedToBackend: boolean;
  nonPunitivePolicy: 'ui-safety-scaffolding-only';
}

const PROHIBITED_PUNITIVE_KEYS = new Set([
  'productivityQuota',
  'rvuTarget',
  'billingRank',
  'disciplinaryFlag',
  'employeeScorecard',
  'leaderboardScore'
]);

const PROHIBITED_PHI_KEYS = new Set([
  'ssn',
  'mrn',
  'patientEmail',
  'patientPhone',
  'patientDob',
  'patientAddress'
]);

function generateCsprngHandoffId(): string {
  const bytes = new Uint8Array(8);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37 + 11) & 0xff;
  }
  return (
    'shf_' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

@Injectable({ providedIn: 'root' })
export class RoleShiftReadinessService {
  private readonly platformId = inject(PLATFORM_ID, { optional: true }) ?? 'browser';
  private readonly circadianService = inject(CircadianSleepinessService, { optional: true });
  private readonly pathwayDocs = inject(RolePathwayDocsService, { optional: true });

  // Active bedside role inspected in the UI shield
  readonly activeRole = signal<CareTeamShiftRole>('physician');

  // Outgoing physician shift outcome signals (Act I)
  readonly startKss = signal<KssScore>(3);
  readonly endKss = signal<KssScore>(6);
  readonly shiftHours = signal<number>(12);
  readonly highAcuityOrderCount = signal<number>(4);
  readonly pajamaMinutesAvoided = signal<number>(125);

  // Role-tailored micro-measures (Act II — 1-tap, zero survey fatigue)
  readonly nurseWardDb = signal<number>(61);
  readonly pharmacistPassScore = signal<PassScore>(3);
  readonly caregiverBurdenScore = signal<number>(4); // 0..12 4-item micro-screener

  // Latest handoff receipt
  readonly lastHandoffReceipt = signal<IClientShiftHandoffReceipt | null>(null);

  readonly kssDelta = computed<number>(() => this.endKss() - this.startKss());

  readonly outgoingDoctorStrain = computed<ShiftStrainTier>(() => {
    const reportedLiveKss = this.circadianService?.clinicianKss() ?? null;
    const effectiveEndKss = reportedLiveKss !== null ? Math.max(this.endKss(), reportedLiveKss) : this.endKss();
    const delta = effectiveEndKss - this.startKss();
    const hrs = this.shiftHours();
    const phase = reportedLiveKss !== null ? this.circadianService?.circadian().phase : undefined;

    if (effectiveEndKss >= 7 || delta >= 4 || hrs > 12 || phase === 'graveyard') {
      return 'high-risk';
    }
    if (effectiveEndKss >= 5 || delta >= 2 || (hrs > 10 && effectiveEndKss >= 4) || phase === 'night') {
      return 'caution';
    }
    return 'clear';
  });

  readonly allRoleProfiles = computed<Record<CareTeamShiftRole, IRoleComponentDisplayProfile>>(() => {
    const mdStrain = this.outgoingDoctorStrain();
    const crossRoleElevated = mdStrain !== 'clear';
    const endKss = this.endKss();
    const delta = this.kssDelta();
    const hrs = this.shiftHours();
    const lateOrders = this.highAcuityOrderCount();
    const pajamaSaved = this.pajamaMinutesAvoided();
    const wardDb = this.nurseWardDb();
    const pass = this.pharmacistPassScore();
    const burden = this.caregiverBurdenScore();

    const mdHigh = mdStrain !== 'clear';
    const physician: IRoleComponentDisplayProfile = {
      role: 'physician',
      roleLabel: 'Physician (MD / DO / NP / PA)',
      roleIcon: '🩺',
      primaryMeasureName: 'Karolinska Shift Delta & Pajama-Time Guard',
      primaryMeasureValueLabel: `KSS ${this.startKss()} -> ${endKss} (${delta >= 0 ? '+' : ''}${delta}) • ${hrs}h Shift • ${pajamaSaved}m Reclaimed`,
      strainTier: mdStrain,
      crossRoleShieldActive: crossRoleElevated,
      maxWorkingMemorySlots: WM_SLOT_MAX,
      activeSafeguards: [
        mdHigh ? 'Collapsed 10D tabs into 4-Slot SBAR Sign-Out Card' : '4-Slot Clinical Synthesis Active',
        mdStrain === 'high-risk' ? 'Dual-confirm armed on high-alert ISMP orders' : 'Standard CPIC / ISMP order checks armed',
        `In-room FHIR R4 SOAP & prior-auth drafted (${pajamaSaved}m pajama time saved)`,
        'Quiet Workshop rule: 0 RVU / HR productivity tracking'
      ],
      adaptivePreviewHeadline: mdHigh
        ? '4-Slot SBAR Sign-Out Card (Fatigue-Compressed Physician View)'
        : '4-Slot Clinical Synthesis (Rested Physician View)',
      adaptivePreviewItems: [
        'S — Active bedside watch items & L1/L2 acuity status pinned',
        'B — Ambient SOAP & ICD-10/SNOMED bundles closed before sign-out',
        `A — Shift KSS ${this.startKss()}->${endKss}; ${lateOrders} late-shift orders flagged for PharmD safety net`,
        'R — Incoming team handoff & prior-auth letter ready in 1 tap'
      ],
      flags: {
        collapseTo4SlotSbar: mdHigh,
        requireHighAlertOrderDoubleConfirm: mdStrain === 'high-risk',
        highContrastSloanMarMode: mdStrain === 'high-risk',
        thermal203DpiLabelReady: true,
        muteNonStatAdvisoryBanners: mdHigh,
        expandIsmpTallManAndDecimalGuard: mdHigh,
        highlightLateShiftOrdersForDoubleCheck: false,
        showOnePagePlainLanguageCard: false
      }
    };

    const rnStrain: ShiftStrainTier =
      mdStrain === 'high-risk' || wardDb >= 68
        ? 'high-risk'
        : mdStrain === 'caution' || wardDb >= 58
          ? 'caution'
          : 'clear';
    const rnShieldOn = rnStrain !== 'clear';
    const nurse: IRoleComponentDisplayProfile = {
      role: 'nurse',
      roleLabel: 'Bedside / Charge Nurse (RN)',
      roleIcon: '🏥',
      primaryMeasureName: 'Ward Acoustic & Alarm Interruption Load (Huush-Paired)',
      primaryMeasureValueLabel: `Ward ${wardDb} dBA • Outgoing MD Strain: ${mdStrain.toUpperCase()}`,
      strainTier: rnStrain,
      crossRoleShieldActive: crossRoleElevated,
      maxWorkingMemorySlots: WM_SLOT_MAX,
      activeSafeguards: [
        rnShieldOn ? 'High-Contrast Sloan 5:1 MAR & 203 DPI Thermal Label Mode ON' : 'Standard Bedside MAR & 203 DPI Label Ready',
        rnShieldOn ? 'Non-STAT advisory popups muted (anti-alarm-fatigue shield)' : 'Balanced bedside notification cadence',
        crossRoleElevated ? `2-RN calm readback highlighted on ${lateOrders} late-shift MD orders` : 'Standard shift handoff readback checklist',
        'Paired with non-punitive Huush ward acoustic moderation'
      ],
      adaptivePreviewHeadline: 'High-Contrast Sloan 5:1 Bedside MAR & 203 DPI Thermal Strip',
      adaptivePreviewItems: [
        'MAR Slot 1 — Due STAT / High-Alert infusions in 5:1 Sloan optotype numerals',
        `MAR Slot 2 — ${lateOrders} late-shift orders tagged for calm bedside verification`,
        'MAR Slot 3 — 1-click 203 DPI wristband / syringe label print armed',
        `MAR Slot 4 — Non-urgent popups suppressed (Ward ${wardDb} dBA acoustic calm)`
      ],
      flags: {
        collapseTo4SlotSbar: true,
        requireHighAlertOrderDoubleConfirm: rnStrain === 'high-risk',
        highContrastSloanMarMode: rnShieldOn,
        thermal203DpiLabelReady: true,
        muteNonStatAdvisoryBanners: rnShieldOn,
        expandIsmpTallManAndDecimalGuard: rnShieldOn,
        highlightLateShiftOrdersForDoubleCheck: crossRoleElevated,
        showOnePagePlainLanguageCard: false
      }
    };

    const pharmStrain: ShiftStrainTier =
      pass >= 5 || mdStrain === 'high-risk'
        ? 'high-risk'
        : pass >= 4 || mdStrain === 'caution'
          ? 'caution'
          : 'clear';
    const pharmLasaOn = pharmStrain !== 'clear' || lateOrders >= 4;
    const pharmacist: IRoleComponentDisplayProfile = {
      role: 'pharmacist',
      roleLabel: 'Clinical Pharmacist (PharmD)',
      roleIcon: '💊',
      primaryMeasureName: 'Penn PVT Vigilance (PASS) & Cross-Role Late-Shift Queue',
      primaryMeasureValueLabel: `PASS ${pass}/7 • ${lateOrders} Late-Shift Orders Queued`,
      strainTier: pharmStrain,
      crossRoleShieldActive: crossRoleElevated,
      maxWorkingMemorySlots: WM_SLOT_MAX,
      activeSafeguards: [
        pharmLasaOn ? 'Expanded ISMP Tall-Man Lettering & Trailing-Zero Decimal Diff ON' : 'Standard ISMP Tall-Man & CPIC PGx Check Active',
        crossRoleElevated ? `Cross-Role Safety Net: Prioritizing ${lateOrders} orders from fatigued MD phase` : 'Routine verification queue ordering',
        'Renal (eGFR) & hepatic dose-delta card pinned to top slot',
        '4-Slot CYP450 / herb-drug interaction matrix enforced'
      ],
      adaptivePreviewHeadline: 'ISMP Tall-Man LASA & Decimal Disambiguation Diff Card',
      adaptivePreviewItems: [
        'LASA Guard — hydrALAZINE vs hydrOXYzine • DOPamine vs DOBUTamine highlighted',
        'Decimal Guard — Naked ".5 mg" & trailing "5.0 mg" auto-blocked (0.5 mg / 5 mg enforced)',
        `Cross-Role Queue — ${lateOrders} end-of-shift orders queued with eGFR/CYP2D6 check`,
        `Vigilance Pacing — Penn PASS ${pass}/7 microsleep guard active`
      ],
      flags: {
        collapseTo4SlotSbar: false,
        requireHighAlertOrderDoubleConfirm: pharmStrain === 'high-risk',
        highContrastSloanMarMode: pass >= 5,
        thermal203DpiLabelReady: false,
        muteNonStatAdvisoryBanners: pass >= 4,
        expandIsmpTallManAndDecimalGuard: pharmLasaOn,
        highlightLateShiftOrdersForDoubleCheck: crossRoleElevated || lateOrders > 0,
        showOnePagePlainLanguageCard: false
      }
    };

    const cgStrain: ShiftStrainTier = burden >= 9 ? 'high-risk' : burden >= 6 || crossRoleElevated ? 'caution' : 'clear';
    const caregiver_ems: IRoleComponentDisplayProfile = {
      role: 'caregiver_ems',
      roleLabel: 'Family Caregiver / EMS / Good Samaritan',
      roleIcon: '🤝',
      primaryMeasureName: '4-Item Caregiver Respite Load / EMS Zero-Test Entry',
      primaryMeasureValueLabel: `Respite Load ${burden}/12 • Zero-Test STAT Ready`,
      strainTier: cgStrain,
      crossRoleShieldActive: crossRoleElevated,
      maxWorkingMemorySlots: WM_SLOT_MAX,
      activeSafeguards: [
        '1-Page Plain-Language Take-Home Card (specialist 10D tabs hidden)',
        '4 Clear Red-Flag Escalation Triggers ("When to Call Clinic or 911")',
        cgStrain !== 'clear' ? 'Caregiver Respite & 30-Second Shift-Memo Card surfaced upfront' : 'Optional family shift memo ready',
        'EMS / Good Samaritan zero-typing STAT access preserved'
      ],
      adaptivePreviewHeadline: '1-Page Plain-Language Bedside & Home Care Card',
      adaptivePreviewItems: [
        '1. Today’s Plan — Plain-language medication schedule (morning / evening)',
        '2. Hydration & Mobility — Clear fall-prevention & nutrition check',
        '3. Red Flags — 4 concrete symptoms that mean "Call Clinic or 911 now"',
        `4. Caregiver Relief — Respite score ${burden}/12; 30s voice handoff memo ready`
      ],
      flags: {
        collapseTo4SlotSbar: true,
        requireHighAlertOrderDoubleConfirm: false,
        highContrastSloanMarMode: true,
        thermal203DpiLabelReady: true,
        muteNonStatAdvisoryBanners: true,
        expandIsmpTallManAndDecimalGuard: false,
        highlightLateShiftOrdersForDoubleCheck: false,
        showOnePagePlainLanguageCard: true
      }
    };

    return {
      physician,
      nurse,
      pharmacist,
      caregiver_ems
    };
  });

  readonly activeRoleProfile = computed<IRoleComponentDisplayProfile>(() => {
    return this.allRoleProfiles()[this.activeRole()];
  });

  selectRole(role: CareTeamShiftRole): void {
    this.activeRole.set(role);
  }

  syncFromPathway(pathway: ClinicalRolePathway): void {
    if (pathway === 'clinician' || pathway === 'resident') {
      this.activeRole.set('physician');
    } else if (pathway === 'executive') {
      this.activeRole.set('nurse');
    } else if (pathway === 'researcher') {
      this.activeRole.set('pharmacist');
    } else if (pathway === 'patient' || pathway === 'chw') {
      this.activeRole.set('caregiver_ems');
    }
    this.pathwayDocs?.setPathway(pathway);
  }

  syncFromSimulatorPhase(params: {
    phaseIndex: number;
    totalPhases: number;
    cumulativePatients: number;
    cumulativeHoursSaved: number;
  }): void {
    const ratio = params.totalPhases > 1 ? params.phaseIndex / (params.totalPhases - 1) : 0;
    const simulatedEndKss = Math.min(9, Math.max(2, Math.round(3 + ratio * 5))) as KssScore;
    const simulatedHours = Math.round((2.5 + ratio * 9.5) * 10) / 10;
    this.startKss.set(3);
    this.endKss.set(simulatedEndKss);
    this.shiftHours.set(simulatedHours);
    this.highAcuityOrderCount.set(Math.max(1, Math.round(params.cumulativePatients * 0.25)));
    this.pajamaMinutesAvoided.set(Math.max(15, Math.round(params.cumulativeHoursSaved * 60)));
  }

  assertNonPunitiveAndZeroPhi(payload: Record<string, unknown>): void {
    const stack: unknown[] = [payload];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current || typeof current !== 'object') continue;
      for (const key of Object.keys(current as Record<string, unknown>)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        if (PROHIBITED_PUNITIVE_KEYS.has(key)) {
          throw new Error(
            `Quiet Workshop Invariant Violation: punitive HR/RVU key "${key}" is prohibited in shift telemetry.`
          );
        }
        if (PROHIBITED_PHI_KEYS.has(key)) {
          throw new Error(
            `Zero-PHI Invariant Violation: patient identifier key "${key}" is prohibited in shift telemetry.`
          );
        }
        const val = (current as Record<string, unknown>)[key];
        if (val && typeof val === 'object') {
          stack.push(val);
        }
      }
    }
  }

  async submitNonPunitiveHandoff(
    extraPayload: Record<string, unknown> = {}
  ): Promise<IClientShiftHandoffReceipt> {
    this.assertNonPunitiveAndZeroPhi(extraPayload);

    const body = {
      outgoingRole: 'physician' as CareTeamShiftRole,
      startKss: this.startKss(),
      endKss: this.endKss(),
      shiftHours: this.shiftHours(),
      highAcuityOrderCount: this.highAcuityOrderCount(),
      pajamaMinutesAvoided: this.pajamaMinutesAvoided(),
      wardDb: this.nurseWardDb(),
      passScore: this.pharmacistPassScore(),
      caregiverBurdenScore: this.caregiverBurdenScore()
    };

    const localReceipt: IClientShiftHandoffReceipt = {
      handoffId: generateCsprngHandoffId(),
      timestampIso: new Date().toISOString(),
      outgoingStrainTier: this.outgoingDoctorStrain(),
      kssDelta: this.kssDelta(),
      syncedToBackend: false,
      nonPunitivePolicy: 'ui-safety-scaffolding-only'
    };

    if (isPlatformBrowser(this.platformId) && typeof fetch === 'function') {
      try {
        const res = await fetch('/api/shift/handoff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (res.ok) {
          const data = await res.json();
          const syncedReceipt: IClientShiftHandoffReceipt = {
            handoffId: typeof data?.handoffId === 'string' ? data.handoffId : localReceipt.handoffId,
            timestampIso: typeof data?.timestampIso === 'string' ? data.timestampIso : localReceipt.timestampIso,
            outgoingStrainTier: this.outgoingDoctorStrain(),
            kssDelta: this.kssDelta(),
            syncedToBackend: true,
            nonPunitivePolicy: 'ui-safety-scaffolding-only'
          };
          this.lastHandoffReceipt.set(syncedReceipt);
          return syncedReceipt;
        }
      } catch {
        // Offline-first fallback: keep deterministic local receipt without console noise
      }
    }

    this.lastHandoffReceipt.set(localReceipt);
    return localReceipt;
  }
}
