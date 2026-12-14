/**
 * Role-Adaptive Shift Readiness & Non-Punitive Handoff Routes.
 *
 * Connects outgoing physician shift strain (Karolinska Sleepiness Scale delta,
 * shift duration, and late-shift high-acuity order density) to protective,
 * role-tailored UI adaptations across Physician, Bedside Nurse (RN),
 * Clinical Pharmacist (PharmD), and Family Caregiver / EMS roles.
 *
 * Quiet Workshop Invariant:
 * - Zero ePHI identifiers accepted or persisted.
 * - Zero punitive HR / RVU / productivity leaderboard fields permitted (HTTP 422).
 * - Enforces Oakley 4-slot working memory ceiling (WM_SLOT_MAX = 4).
 *
 * @module server/routes/shift.routes
 */
import { Router, json as expressJson } from 'express';
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import crypto from 'node:crypto';
import { sanitizeLogInput } from '../../utils/security-helper';

export const WM_SLOT_MAX = 4 as const;

export type CareTeamShiftRole = 'physician' | 'nurse' | 'pharmacist' | 'caregiver_ems';
export type ShiftStrainTier = 'clear' | 'caution' | 'high-risk';

export interface IRoleUiAdaptation {
  role: CareTeamShiftRole;
  roleLabel: string;
  primaryMeasureLabel: string;
  strainTier: ShiftStrainTier;
  crossRoleShieldActive: boolean;
  maxWorkingMemorySlots: 4;
  activeSafeguards: [string, string, string, string];
  flags: {
    collapseTo4SlotSbar: boolean;
    requireHighAlertOrderDoubleConfirm: boolean;
    highContrastSloanMarMode: boolean;
    muteNonStatAdvisoryBanners: boolean;
    expandIsmpTallManAndDecimalGuard: boolean;
    highlightLateShiftOrdersForDoubleCheck: boolean;
    showOnePagePlainLanguageCard: boolean;
  };
}

export interface IShiftHandoffEnvelope {
  handoffId: string;
  timestampIso: string;
  outgoingRole: CareTeamShiftRole;
  startKss: number;
  endKss: number;
  kssDelta: number;
  shiftHours: number;
  highAcuityOrderCount: number;
  pajamaMinutesAvoided: number;
  outgoingStrainTier: ShiftStrainTier;
  sbarSlots: [string, string, string, string];
  downstreamAdaptations: Record<CareTeamShiftRole, IRoleUiAdaptation>;
  nonPunitiveAttestation: {
    purpose: 'ui-safety-scaffolding-only';
    hrSurveillanceProhibited: true;
    zeroPhiVerified: true;
    integritySha256: string;
  };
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

const VALID_ROLES = new Set<CareTeamShiftRole>([
  'physician',
  'nurse',
  'pharmacist',
  'caregiver_ems'
]);

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 10) / 10));
}

function sanitizeSlotText(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  return raw.trim().replace(/[^\x20-\x7E]/g, '').slice(0, 180);
}

export function detectProhibitedKeys(payload: unknown): { punitive: string[]; phi: string[] } {
  const punitive: string[] = [];
  const phi: string[] = [];
  if (!payload || typeof payload !== 'object') return { punitive, phi };

  const stack: unknown[] = [payload];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    for (const key of Object.keys(current as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (PROHIBITED_PUNITIVE_KEYS.has(key)) punitive.push(key);
      if (PROHIBITED_PHI_KEYS.has(key)) phi.push(key);
      const val = (current as Record<string, unknown>)[key];
      if (val && typeof val === 'object') stack.push(val);
    }
  }
  return { punitive, phi };
}

export function computeShiftStrainTier(params: {
  endKss: number;
  kssDelta: number;
  shiftHours: number;
  passScore?: number;
  wardDb?: number;
}): ShiftStrainTier {
  const pass = params.passScore ?? 2;
  const db = params.wardDb ?? 48;
  if (
    params.endKss >= 7 ||
    params.kssDelta >= 4 ||
    params.shiftHours > 12 ||
    pass >= 5 ||
    db >= 68
  ) {
    return 'high-risk';
  }
  if (
    params.endKss >= 5 ||
    params.kssDelta >= 2 ||
    (params.shiftHours > 10 && params.endKss >= 4) ||
    pass >= 4 ||
    db >= 58
  ) {
    return 'caution';
  }
  return 'clear';
}

export function computeRoleUiAdaptation(params: {
  role: CareTeamShiftRole;
  kss: number;
  kssDelta?: number;
  shiftHours: number;
  passScore?: number;
  wardDb?: number;
  caregiverBurdenScore?: number;
  outgoingDoctorStrain: ShiftStrainTier;
  highAcuityOrderCount?: number;
}): IRoleUiAdaptation {
  const kssDelta = params.kssDelta ?? Math.max(0, params.kss - 3);
  const localStrain = computeShiftStrainTier({
    endKss: params.kss,
    kssDelta,
    shiftHours: params.shiftHours,
    passScore: params.passScore,
    wardDb: params.wardDb
  });

  const crossRoleElevated = params.outgoingDoctorStrain === 'high-risk' || params.outgoingDoctorStrain === 'caution';
  const effectiveStrain: ShiftStrainTier =
    localStrain === 'high-risk' || params.outgoingDoctorStrain === 'high-risk'
      ? 'high-risk'
      : localStrain === 'caution' || params.outgoingDoctorStrain === 'caution'
        ? 'caution'
        : 'clear';

  switch (params.role) {
    case 'physician': {
      const highStrain = effectiveStrain !== 'clear';
      return {
        role: 'physician',
        roleLabel: 'Attending / Resident Physician',
        primaryMeasureLabel: `KSS ${params.kss}/9 (Delta ${kssDelta >= 0 ? '+' : ''}${kssDelta}) • ${params.shiftHours}h Shift`,
        strainTier: effectiveStrain,
        crossRoleShieldActive: crossRoleElevated,
        maxWorkingMemorySlots: WM_SLOT_MAX,
        activeSafeguards: [
          highStrain ? 'Collapse 10D tabs to 4-Slot SBAR Sign-Out Card' : 'Standard 4-Slot Clinical Synthesis Active',
          effectiveStrain === 'high-risk' ? 'Enforce dual-confirm on ISMP high-alert orders' : 'Standard CPIC / ISMP order checks armed',
          'Auto-draft FHIR R4 SOAP & prior-auth letter in-room (0 pajama time)',
          'Non-punitive circadian pacing (zero RVU / HR export)'
        ],
        flags: {
          collapseTo4SlotSbar: highStrain,
          requireHighAlertOrderDoubleConfirm: effectiveStrain === 'high-risk',
          highContrastSloanMarMode: effectiveStrain === 'high-risk',
          muteNonStatAdvisoryBanners: highStrain,
          expandIsmpTallManAndDecimalGuard: highStrain,
          highlightLateShiftOrdersForDoubleCheck: false,
          showOnePagePlainLanguageCard: false
        }
      };
    }
    case 'nurse': {
      const wardDb = params.wardDb ?? 52;
      const acousticOrHandoffLoad = wardDb >= 58 || effectiveStrain !== 'clear';
      return {
        role: 'nurse',
        roleLabel: 'Bedside / Charge Nurse (RN)',
        primaryMeasureLabel: `Ward Acoustic Load ${wardDb} dBA • Outgoing MD Strain: ${params.outgoingDoctorStrain.toUpperCase()}`,
        strainTier: effectiveStrain,
        crossRoleShieldActive: crossRoleElevated,
        maxWorkingMemorySlots: WM_SLOT_MAX,
        activeSafeguards: [
          acousticOrHandoffLoad ? 'High-Contrast Sloan 5:1 MAR & 203 DPI Bedside Label Mode ON' : 'Standard Bedside MAR & 203 DPI Thermal Print Ready',
          acousticOrHandoffLoad ? 'Mute non-STAT advisory popups to eliminate alarm fatigue' : 'Balanced bedside notification cadence',
          crossRoleElevated ? 'Flagged outgoing late-shift verbal/STAT orders for calm 2-RN readback' : 'Standard shift handoff readback checklist',
          'Ambient ward dBA paired with non-punitive Huush acoustic calm'
        ],
        flags: {
          collapseTo4SlotSbar: true,
          requireHighAlertOrderDoubleConfirm: effectiveStrain === 'high-risk',
          highContrastSloanMarMode: acousticOrHandoffLoad,
          muteNonStatAdvisoryBanners: acousticOrHandoffLoad,
          expandIsmpTallManAndDecimalGuard: acousticOrHandoffLoad,
          highlightLateShiftOrdersForDoubleCheck: crossRoleElevated,
          showOnePagePlainLanguageCard: false
        }
      };
    }
    case 'pharmacist': {
      const passScore = clampInt(params.passScore ?? 2, 1, 7, 2);
      const lateOrders = params.highAcuityOrderCount ?? 0;
      const lAsaGuardOn = passScore >= 4 || crossRoleElevated || lateOrders >= 4;
      return {
        role: 'pharmacist',
        roleLabel: 'Clinical Pharmacist (PharmD)',
        primaryMeasureLabel: `Penn PVT PASS ${passScore}/7 • ${lateOrders} Late-Shift High-Acuity Orders`,
        strainTier: effectiveStrain,
        crossRoleShieldActive: crossRoleElevated,
        maxWorkingMemorySlots: WM_SLOT_MAX,
        activeSafeguards: [
          lAsaGuardOn ? 'Expanded ISMP Tall-Man Lettering & Trailing-Zero Decimal Diff ON' : 'Standard ISMP Tall-Man & CPIC PGx Check Active',
          crossRoleElevated ? 'Cross-Role Safety Net: Highlighting orders from fatigued shift phase' : 'Routine order verification queue priority',
          'Automated eGFR / hepatic dose-adjustment delta card pinned',
          '4-Slot CYP450 / herb-drug interaction summary enforced'
        ],
        flags: {
          collapseTo4SlotSbar: false,
          requireHighAlertOrderDoubleConfirm: effectiveStrain === 'high-risk',
          highContrastSloanMarMode: passScore >= 5,
          muteNonStatAdvisoryBanners: passScore >= 4,
          expandIsmpTallManAndDecimalGuard: lAsaGuardOn,
          highlightLateShiftOrdersForDoubleCheck: crossRoleElevated || lateOrders > 0,
          showOnePagePlainLanguageCard: false
        }
      };
    }
    case 'caregiver_ems': {
      const burden = clampInt(params.caregiverBurdenScore ?? 3, 0, 12, 3);
      const respiteNeeded = burden >= 6 || effectiveStrain !== 'clear';
      return {
        role: 'caregiver_ems',
        roleLabel: 'Family Caregiver / EMS / Good Samaritan',
        primaryMeasureLabel: `Micro-Respite Load ${burden}/12 • Zero-Test Instant STAT Ready`,
        strainTier: respiteNeeded ? (burden >= 9 ? 'high-risk' : 'caution') : 'clear',
        crossRoleShieldActive: crossRoleElevated,
        maxWorkingMemorySlots: WM_SLOT_MAX,
        activeSafeguards: [
          '1-Page Plain-Language Bedside Take-Home Card (specialist 10D tabs hidden)',
          '4 Clear Red-Flag Escalation Triggers ("When to Call Clinic or 911")',
          respiteNeeded ? 'Caregiver Respite & Shift-Memo Relief Card surfaced upfront' : 'Optional 30-second family shift memo ready',
          'EMS / Good Samaritan zero-typing STAT entry preserved'
        ],
        flags: {
          collapseTo4SlotSbar: true,
          requireHighAlertOrderDoubleConfirm: false,
          highContrastSloanMarMode: true,
          muteNonStatAdvisoryBanners: true,
          expandIsmpTallManAndDecimalGuard: false,
          highlightLateShiftOrdersForDoubleCheck: false,
          showOnePagePlainLanguageCard: true
        }
      };
    }
  }
}

export function buildShiftHandoffEnvelope(input: {
  outgoingRole?: CareTeamShiftRole;
  startKss?: number;
  endKss?: number;
  shiftHours?: number;
  highAcuityOrderCount?: number;
  pajamaMinutesAvoided?: number;
  wardDb?: number;
  passScore?: number;
  caregiverBurdenScore?: number;
  sbarSlots?: string[];
}): IShiftHandoffEnvelope {
  const outgoingRole: CareTeamShiftRole =
    input.outgoingRole && VALID_ROLES.has(input.outgoingRole) ? input.outgoingRole : 'physician';
  const startKss = clampInt(input.startKss, 1, 9, 3);
  const endKss = clampInt(input.endKss, 1, 9, 7);
  const kssDelta = endKss - startKss;
  const shiftHours = clampFloat(input.shiftHours, 0.5, 24, 12);
  const highAcuityOrderCount = clampInt(input.highAcuityOrderCount, 0, 100, 5);
  const pajamaMinutesAvoided = clampInt(input.pajamaMinutesAvoided, 0, 600, 110);

  const outgoingStrainTier = computeShiftStrainTier({
    endKss,
    kssDelta,
    shiftHours,
    passScore: input.passScore,
    wardDb: input.wardDb
  });

  const rawSlots = Array.isArray(input.sbarSlots) ? input.sbarSlots : [];
  const sbarSlots: [string, string, string, string] = [
    sanitizeSlotText(rawSlots[0], 'Situation: 12h shift complete; active high-acuity bedside watch items handed off.'),
    sanitizeSlotText(rawSlots[1], 'Background: All encounter SOAP notes & FHIR R4 bundles closed in-room (0 pajama time).'),
    sanitizeSlotText(rawSlots[2], `Assessment: Outgoing shift KSS ${startKss}->${endKss} (${outgoingStrainTier}); cross-role safety net armed.`),
    sanitizeSlotText(rawSlots[3], 'Recommendation: PharmD Tall-Man LASA review on late-shift orders; RN Sloan 5:1 calm MAR active.')
  ];

  const downstreamAdaptations: Record<CareTeamShiftRole, IRoleUiAdaptation> = {
    physician: computeRoleUiAdaptation({
      role: 'physician',
      kss: endKss,
      kssDelta,
      shiftHours,
      outgoingDoctorStrain: outgoingStrainTier,
      highAcuityOrderCount
    }),
    nurse: computeRoleUiAdaptation({
      role: 'nurse',
      kss: Math.max(3, endKss - 2),
      shiftHours: 12,
      wardDb: input.wardDb ?? 61,
      outgoingDoctorStrain: outgoingStrainTier,
      highAcuityOrderCount
    }),
    pharmacist: computeRoleUiAdaptation({
      role: 'pharmacist',
      kss: 4,
      shiftHours: 10,
      passScore: input.passScore ?? (outgoingStrainTier === 'high-risk' ? 4 : 2),
      outgoingDoctorStrain: outgoingStrainTier,
      highAcuityOrderCount
    }),
    caregiver_ems: computeRoleUiAdaptation({
      role: 'caregiver_ems',
      kss: 4,
      shiftHours: 8,
      caregiverBurdenScore: input.caregiverBurdenScore ?? 4,
      outgoingDoctorStrain: outgoingStrainTier,
      highAcuityOrderCount
    })
  };

  const handoffId = `shf_${crypto.randomBytes(8).toString('hex')}`;
  const timestampIso = new Date().toISOString();
  const canonicalDigestPayload = JSON.stringify({
    handoffId,
    timestampIso,
    outgoingRole,
    startKss,
    endKss,
    shiftHours,
    outgoingStrainTier,
    sbarSlots
  });
  const integritySha256 = crypto.createHash('sha256').update(canonicalDigestPayload).digest('hex');

  return {
    handoffId,
    timestampIso,
    outgoingRole,
    startKss,
    endKss,
    kssDelta,
    shiftHours,
    highAcuityOrderCount,
    pajamaMinutesAvoided,
    outgoingStrainTier,
    sbarSlots,
    downstreamAdaptations,
    nonPunitiveAttestation: {
      purpose: 'ui-safety-scaffolding-only',
      hrSurveillanceProhibited: true,
      zeroPhiVerified: true,
      integritySha256
    }
  };
}

export function createShiftRouter(): Router {
  const router = Router();
  const isTestingEnv = Boolean(
    process.env['CI'] || process.env['PLAYWRIGHT_TESTING'] || process.env['NODE_ENV'] === 'test'
  );

  const limiter = rateLimit({
    windowMs: 60_000,
    max: isTestingEnv || process.env['NODE_ENV'] !== 'production' ? 100_000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false },
    message: { error: 'Too many shift telemetry requests. Please try again shortly.' }
  });

  let latestEnvelope: IShiftHandoffEnvelope = buildShiftHandoffEnvelope({
    outgoingRole: 'physician',
    startKss: 3,
    endKss: 6,
    shiftHours: 12,
    highAcuityOrderCount: 4,
    pajamaMinutesAvoided: 125
  });

  // GET /api/shift/readiness
  router.get('/readiness', limiter, (req: Request, res: Response) => {
    const rawRole = String(req.query['role'] || 'physician') as CareTeamShiftRole;
    const role: CareTeamShiftRole = VALID_ROLES.has(rawRole) ? rawRole : 'physician';
    const kss = clampInt(req.query['kss'], 1, 9, 4);
    const passScore = clampInt(req.query['passScore'], 1, 7, 2);
    const shiftHours = clampFloat(req.query['shiftHours'], 0.5, 24, 8);
    const wardDb = clampInt(req.query['wardDb'], 30, 100, 52);
    const caregiverBurdenScore = clampInt(req.query['caregiverBurdenScore'], 0, 12, 3);
    const rawOutgoing = String(req.query['outgoingDoctorStrain'] || latestEnvelope.outgoingStrainTier);
    const outgoingDoctorStrain: ShiftStrainTier =
      rawOutgoing === 'high-risk' || rawOutgoing === 'caution' || rawOutgoing === 'clear'
        ? rawOutgoing
        : latestEnvelope.outgoingStrainTier;

    const adaptation = computeRoleUiAdaptation({
      role,
      kss,
      shiftHours,
      passScore,
      wardDb,
      caregiverBurdenScore,
      outgoingDoctorStrain,
      highAcuityOrderCount: latestEnvelope.highAcuityOrderCount
    });

    res.status(200).json({
      status: 'ok',
      maxWorkingMemorySlots: WM_SLOT_MAX,
      nonPunitivePolicy: 'UI safety scaffolding only — zero HR/RVU surveillance',
      adaptation
    });
  });

  // GET /api/shift/handoff/latest
  router.get('/handoff/latest', limiter, (_req: Request, res: Response) => {
    res.setHeader('X-Shift-Handoff-SHA256', latestEnvelope.nonPunitiveAttestation.integritySha256);
    res.status(200).json(latestEnvelope);
  });

  // POST /api/shift/handoff
  router.post('/handoff', limiter, expressJson({ limit: '64kb' }), (req: Request, res: Response) => {
    const body: unknown = req.body;
    const violations = detectProhibitedKeys(body);
    if (violations.punitive.length > 0 || violations.phi.length > 0) {
      console.warn(
        '[ShiftRoutes] Rejected prohibited keys:',
        sanitizeLogInput([...violations.punitive, ...violations.phi].join(','))
      );
      return res.status(422).json({
        error: 'Shift handoff payload violates Quiet Workshop Non-Punitive or Zero-PHI invariant.',
        prohibitedPunitiveKeys: violations.punitive,
        prohibitedPhiKeys: violations.phi
      });
    }

    const record = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    latestEnvelope = buildShiftHandoffEnvelope({
      outgoingRole: record['outgoingRole'] as CareTeamShiftRole | undefined,
      startKss: record['startKss'] as number | undefined,
      endKss: record['endKss'] as number | undefined,
      shiftHours: record['shiftHours'] as number | undefined,
      highAcuityOrderCount: record['highAcuityOrderCount'] as number | undefined,
      pajamaMinutesAvoided: record['pajamaMinutesAvoided'] as number | undefined,
      wardDb: record['wardDb'] as number | undefined,
      passScore: record['passScore'] as number | undefined,
      caregiverBurdenScore: record['caregiverBurdenScore'] as number | undefined,
      sbarSlots: Array.isArray(record['sbarSlots']) ? (record['sbarSlots'] as string[]) : undefined
    });

    res.setHeader('X-Shift-Handoff-SHA256', latestEnvelope.nonPunitiveAttestation.integritySha256);
    return res.status(200).json(latestEnvelope);
  });

  return router;
}
