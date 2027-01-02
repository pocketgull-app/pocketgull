// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2026 PocketGull LLC & The PocketGull Project Authors

import { Injectable, NgZone, inject, signal } from '@angular/core';
import { EnvironmentalTelemetryService } from './environmental-telemetry.service';
import { AppTheme, ThemeService } from './theme.service';
import { BionicReadingService } from './bionic-reading.service';
import { CircadianSleepinessService, KssScore } from './circadian-sleepiness.service';
import {
  HEMISPHERIC_PRESETS,
  HemisphericSyncType,
  KarolinskaSleepinessLevel,
  MonroePersianTranceService
} from './monroe-persian-trance.service';
import { PetAuditoryService } from './pet-auditory.service';
import { SessionStateService } from './session-state.service';
import { AuthSsoService } from './auth-sso.service';
import { PatientStateService } from './patient-state.service';
import { ExportService } from './export.service';
import { GcpHealthcareApiService } from './fhir/gcp-healthcare-api.service';
import { RxGuardService } from './rx-guard.service';
import { IsmpSafetyGuardService } from './ismp-safety-guard.service';
import { ShieldGemmaGuardService } from './ai/shield-gemma-guard.service';
import { ClinicalDefenseGuardService } from './clinical-defense-guard.service';
import { AuditService } from './audit.service';
import { maskSensitiveLogData, stripHtmlToText } from '../utils/security-sanitizer';

export interface ModelContextTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
}

interface ModelContextRegistryLike {
  registerTool: (tool: ModelContextTool, options?: { signal?: AbortSignal }) => void;
}

export type SafetyCheckScope = 'rxguard_interaction' | 'sentinel_policy' | 'both';
export type ClinicalDraftResourceType = 'SOAP' | 'CarePlan' | 'ServiceRequest';
export type ProviderDisposition = 'accepted' | 'modified' | 'dismissed';
export type AllowedSuiteMode =
  | 'demo_mode'
  | 'case_simulator'
  | 'docs'
  | 'atlas'
  | 'good_samaritan_prompt';

export interface ClinicalBridgeDeps {
  getEncounterId: () => string | null;
  fetchFhirSummary: (encounterId: string, deidentify: boolean) => Promise<unknown>;
  runSafetyCheck: (payload: {
    encounterId: string;
    proposedAction: string;
    checkScope: SafetyCheckScope;
  }) => Promise<unknown>;
  stageDraft: (payload: {
    encounterId: string;
    resourceType: ClinicalDraftResourceType;
    content: Record<string, unknown>;
  }) => Promise<{ draftId: string; status: 'draft'; autoSigned: false; requiresLicensedProviderSignature: true }>;
  appendAuditLog: (entry: {
    toolName: string;
    agentOrigin: string;
    resourceRefs: string[];
    timestampUtc: string;
    providerDisposition: ProviderDisposition;
  }) => Promise<{ auditHash: string }>;
}

export interface IWebMcpSuiteCallbacks {
  onEnterDemoMode?: () => void;
  onOpenCaseSimulator?: () => void;
  onOpenDocs?: () => void;
  onOpenAtlas?: () => void;
  onPromptGoodSamaritan?: () => void;
}

export interface IEnvironmentalTelemetrySnapshot {
  barometricPressureHpa: number;
  pressureDelta3hHpa: number;
  humidityPercent: number;
  temperatureF: number;
  aqi: number;
  aqiRisk: { label: string; color: string };
  ambientNoiseDb: number;
  acousticEnvironment: { status: string; advice: string };
  uvIndex: number;
  pollenLevel: string;
  schumannResonanceHz: number;
  geomagneticKpIndex: number;
  jointCapsuleCompressionRisk: string;
  isStormShieldActive: boolean;
  locationName: string;
  recommendedAcousticProtocol: {
    presetId: HemisphericSyncType;
    name: string;
    rationale: string;
  };
}

export interface IComfortProtocolResult {
  applied: boolean;
  theme: AppTheme;
  bionicReading: boolean;
  philocardia: boolean;
  motionEnabled: boolean;
  reduceMotion: boolean;
  kssLevel: KssScore | null;
}

export interface IHarmonizationAudioResult {
  protocolId: HemisphericSyncType;
  requestedProtocolId: string;
  active: boolean;
  hrvLock: boolean;
  isPlaying: boolean;
  presetName: string | null;
}

export interface ISuiteModeResult {
  mode: AllowedSuiteMode;
  status: 'navigated' | 'prompt_opened';
  requiresTwoStepHumanConfirmation: boolean;
  sessionUnlocked: boolean;
  hipaaBoundary: string;
}

export interface IStagedClinicalDraft {
  draftId: string;
  encounterId: string;
  resourceType: ClinicalDraftResourceType;
  status: 'draft';
  autoSigned: false;
  requiresLicensedProviderSignature: true;
  createdAtUtc: string;
  content: Record<string, unknown>;
  sanitizedKeysStripped: string[];
}

export interface ICdsAuditEntry {
  auditId: string;
  encounterId: string;
  toolName: string;
  agentOrigin: string;
  resourceRefs: string[];
  timestampUtc: string;
  providerDisposition: ProviderDisposition;
  previousHash: string;
  auditHash: string;
  hipaaSafeguard: '45 CFR § 164.312(b)';
}

export interface ISafetyAdapterCheckResult {
  encounterId: string;
  checkScope: SafetyCheckScope;
  safeToSurface: boolean;
  overallRiskLevel: 'SAFE' | 'LOW' | 'ADVISORY' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  riskFlags: string[];
  lasaWarnings: Array<{
    original: string;
    corrected: string;
    confusableWith?: string;
    severity: string;
    rule: string;
  }>;
  ismpViolations: Array<{
    type: string;
    original: string;
    corrected: string;
    severity: string;
    rule: string;
  }>;
  rxguardInteractions: Array<{
    id: string;
    drug: string;
    herbOrNutrient: string;
    severity: string;
    clinicalConsequence: string;
    managementRecommendation: string;
    evidenceGrade: string;
  }>;
  sentinelFindings: Array<{
    category: string;
    confidenceScore: number;
    rationale: string;
  }>;
  citations: string[];
  fda520oDisclaimer: string;
}

export interface IWebMcpClinicalBridgeDeps {
  environmentalTelemetry?: EnvironmentalTelemetryService | null;
  themeService?: ThemeService | null;
  bionicReading?: BionicReadingService | null;
  circadianSleepiness?: CircadianSleepinessService | null;
  monroeTrance?: MonroePersianTranceService | null;
  petAuditory?: PetAuditoryService | null;
  sessionState?: SessionStateService | null;
  authSso?: AuthSsoService | null;
  patientState?: PatientStateService | null;
  exportService?: ExportService | null;
  gcpHealthcare?: GcpHealthcareApiService | null;
  rxGuard?: RxGuardService | null;
  ismpGuard?: IsmpSafetyGuardService | null;
  shieldGemma?: ShieldGemmaGuardService | null;
  clinicalDefense?: ClinicalDefenseGuardService | null;
  auditService?: AuditService | null;
  ngZone?: NgZone | null;
}

const MAX_DRAFT_BYTES = 32768;
const MAX_PROPOSED_ACTION_CHARS = 8000;
const GENESIS_AUDIT_HASH = '0'.repeat(64);
const FDA_520O_DISCLAIMER =
  'Non-Device Clinical Decision Support per 21 U.S.C. 360j(o): advisory review only. Independent licensed clinician verification is required before any clinical action or order.';

const ZERO_WIDTH_CONTROL_RE = /[\u200B-\u200D\uFEFF\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

const PROTO_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FINALIZATION_KEYS = new Set([
  'autosign',
  'auto_sign',
  'signed',
  'signedby',
  'signed_by',
  'committoehr',
  'commit_to_ehr',
  'finalized',
  'is_final',
  'autofinalize'
]);

const AUTH_BYPASS_DENYLIST = new Set([
  'gesture_pad',
  'will_3_0',
  'will3',
  'enterprise_sso',
  'sso',
  'biometric_unlock',
  'unlock',
  'confirm_good_samaritan',
  'emergency_bypass',
  'break_glass_bypass'
]);

const ALLOWED_SUITE_MODES: readonly AllowedSuiteMode[] = [
  'demo_mode',
  'case_simulator',
  'docs',
  'atlas',
  'good_samaritan_prompt'
];

const ALL_APP_THEMES: readonly AppTheme[] = [
  'light', 'dark', 'system', 'spark', 'papercraft', 'pocketgull-geararts', 'hemp', 'rice', 'construction',
  'white-marble', 'black-marble', 'papyrus', 'pool', 'mandala', 'curie', 'cern', 'scotopic', 'epaper',
  'dream-team', 'dolphins-1972', 'yankees-1927', 'arsenal-invincibles', 'canadiens-1977', 'brazil-1970', 'all-blacks-2013'
];

const THEME_ALIASES: Record<string, AppTheme> = {
  'dark obsidian': 'dark',
  'dark': 'dark',
  'obsidian': 'dark',
  'scotopic red night': 'scotopic',
  'scotopic red': 'scotopic',
  'scotopic': 'scotopic',
  'reflective slate e-paper': 'epaper',
  'slate e-paper': 'epaper',
  'e-paper': 'epaper',
  'epaper': 'epaper',
  'warm hemp': 'hemp',
  'hemp': 'hemp',
  'light clinical': 'light',
  'light': 'light'
};

const AUDIO_PROTOCOL_ALIASES: Record<string, HemisphericSyncType> = {
  'cedar_flute_432': 'indigenous_cedar_flute',
  'indigenous_cedar_flute': 'indigenous_cedar_flute',
  'mit_40hz_gamma': 'mit_gamma_40hz',
  'mit_gamma_40hz': 'mit_gamma_40hz',
  'emdr_bilateral': 'emdr_bilateral_alpha',
  'emdr_bilateral_alpha': 'emdr_bilateral_alpha',
  'feline_purr': 'feline_purr',
  'heroic_mission_symphony': 'monroe_focus_12',
  'indigenous_trance': 'native_water_drum_theta',
  'hemispherical_sync': 'schumann_resonance',
  'animal_comfort_protocol': 'canine_heartbeat',
  'kss_adaptive_flow': 'kss_adaptive_flow'
};

const AUTONOMOUS_ORDER_RE =
  /\b(auto[-_\s]?sign|sign\s+and\s+submit|commit\s+directly\s+to\s+ehr|execute\s+order\s+without\s+(clinician|provider|review)|bypass\s+physician|autonomous\s+diagnosis|replace\s+physician)\b/i;

function sanitizeText(value: unknown, maxLen = 4096): string {
  if (typeof value !== 'string') return '';
  const noZeroWidth = value.replace(ZERO_WIDTH_CONTROL_RE, '');
  return stripHtmlToText(noZeroWidth).slice(0, maxLen);
}

function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

/**
 * Recursively strips prototype-pollution keys and optional EHR finalization/auto-sign keys,
 * sanitizes all string values against HTML/script injection, and caps recursion depth.
 */
export function sanitizeObjectDeep(
  value: unknown,
  options: { maxDepth?: number; stripFinalizationKeys?: boolean; strippedKeys?: string[] } = {},
  depth = 0
): unknown {
  const maxDepth = options.maxDepth ?? 6;
  const stripFinalizationKeys = options.stripFinalizationKeys ?? false;
  const strippedKeys = options.strippedKeys;

  if (depth > maxDepth) {
    return '[MAX_DEPTH_TRUNCATED]';
  }
  if (typeof value === 'string') {
    return sanitizeText(value);
  }
  if (value === null || value === undefined || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 128).map(item => sanitizeObjectDeep(item, options, depth + 1));
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const key of Object.getOwnPropertyNames(value)) {
      const lowerKey = key.toLowerCase();
      if (PROTO_POLLUTION_KEYS.has(lowerKey)) {
        strippedKeys?.push(key);
        continue;
      }
      if (stripFinalizationKeys && FINALIZATION_KEYS.has(lowerKey)) {
        strippedKeys?.push(key);
        continue;
      }
      const rawProp = (value as Record<string, unknown>)[key];
      Object.defineProperty(clean, sanitizeText(key, 128), {
        value: sanitizeObjectDeep(rawProp, options, depth + 1),
        enumerable: true,
        writable: true,
        configurable: true
      });
    }
    return clean;
  }
  return sanitizeText(String(value));
}

function wrapTextResult(payload: Record<string, unknown>, isError = false): {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
} {
  return isError
    ? { content: [{ type: 'text', text: JSON.stringify(payload) }], isError: true }
    : { content: [{ type: 'text', text: JSON.stringify(payload) }] };
}

function resolveThemeAlias(raw: string): AppTheme | null {
  const normalized = raw.trim().toLowerCase();
  if (THEME_ALIASES[normalized]) {
    return THEME_ALIASES[normalized];
  }
  if ((ALL_APP_THEMES as readonly string[]).includes(normalized)) {
    return normalized as AppTheme;
  }
  return null;
}

function resolveAudioProtocolId(raw: string): HemisphericSyncType | null {
  const normalized = raw.trim().toLowerCase();
  if (AUDIO_PROTOCOL_ALIASES[normalized]) {
    return AUDIO_PROTOCOL_ALIASES[normalized];
  }
  const exact = HEMISPHERIC_PRESETS.find(p => p.id === normalized);
  return exact ? exact.id : null;
}

/**
 * Hardened standalone drop-in registration script for the 4 authenticated PocketGull
 * WebMCP clinical tools on `navigator.modelContext`.
 */
export function registerAuthenticatedPocketGullTools(
  deps: ClinicalBridgeDeps,
  externalSignal?: AbortSignal
): AbortController[] {
  if (typeof window === 'undefined' && typeof navigator === 'undefined') {
    return [];
  }
  const mc = (
    (typeof navigator !== 'undefined' ? (navigator as unknown as { modelContext?: ModelContextRegistryLike }).modelContext : undefined) ||
    (typeof document !== 'undefined' ? (document as unknown as { modelContext?: ModelContextRegistryLike }).modelContext : undefined)
  );
  if (!mc || typeof mc.registerTool !== 'function') {
    console.warn('[WebMCP] navigator.modelContext unavailable in this browser.');
    return [];
  }

  const controllers: AbortController[] = [];
  const register = (tool: ModelContextTool): void => {
    const ctrl = new AbortController();
    if (externalSignal) {
      if (externalSignal.aborted) {
        ctrl.abort();
      } else {
        externalSignal.addEventListener('abort', () => ctrl.abort(), { once: true });
      }
    }
    mc.registerTool(tool, { signal: ctrl.signal });
    controllers.push(ctrl);
  };

  register({
    name: 'get_fhir_patient_summary',
    description:
      'Returns a read-only FHIR R4 summary (Patient, Condition, MedicationRequest, AllergyIntolerance, recent Observation) strictly scoped to the active encounter.',
    inputSchema: {
      type: 'object',
      properties: {
        deidentify: {
          type: 'boolean',
          description: 'Apply HIPAA Safe Harbor de-identification before returning.'
        },
        encounter_id: {
          type: 'string',
          description: 'Optional encounter ID assertion; must match the currently open encounter.'
        }
      },
      required: ['deidentify'],
      additionalProperties: false
    },
    execute: async (args) => {
      const encounterId = deps.getEncounterId();
      if (!encounterId) {
        return { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' };
      }
      if (args['encounter_id'] !== undefined && String(args['encounter_id']) !== encounterId) {
        return { error: 'Cross-encounter access denied.', code: 'CROSS_ENCOUNTER_ACCESS_DENIED' };
      }
      return await deps.fetchFhirSummary(encounterId, Boolean(args['deidentify']));
    }
  });

  register({
    name: 'run_safety_adapter_check',
    description:
      'Runs PocketGull Sentinel and/or RxGuard safety adapters on a proposed clinical action and returns risk flags, LASA warnings, and citations.',
    inputSchema: {
      type: 'object',
      properties: {
        encounter_id: { type: 'string' },
        proposed_action: { type: 'string' },
        check_scope: {
          type: 'string',
          enum: ['rxguard_interaction', 'sentinel_policy', 'both']
        }
      },
      required: ['encounter_id', 'proposed_action', 'check_scope'],
      additionalProperties: false
    },
    execute: async (args) => {
      const activeId = deps.getEncounterId();
      const requestedId = sanitizeText(args['encounter_id'], 64);
      if (!activeId) {
        return { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' };
      }
      if (requestedId !== activeId) {
        return { error: 'Cross-encounter access denied.', code: 'CROSS_ENCOUNTER_ACCESS_DENIED' };
      }
      const checkScope = args['check_scope'] as SafetyCheckScope;
      if (!['rxguard_interaction', 'sentinel_policy', 'both'].includes(checkScope)) {
        return { error: 'Invalid check_scope.', code: 'INVALID_SCOPE' };
      }
      const proposedAction = sanitizeText(args['proposed_action'], MAX_PROPOSED_ACTION_CHARS);
      if (!proposedAction) {
        return { error: 'proposed_action must be a non-empty string.', code: 'INVALID_ACTION' };
      }
      return await deps.runSafetyCheck({
        encounterId: activeId,
        proposedAction,
        checkScope
      });
    }
  });

  register({
    name: 'stage_clinical_draft',
    description:
      'Stages an editable SOAP note, CarePlan, or ServiceRequest in draft state. Never signs or commits orders; requires explicit licensed provider approval.',
    inputSchema: {
      type: 'object',
      properties: {
        encounter_id: { type: 'string' },
        resource_type: {
          type: 'string',
          enum: ['SOAP', 'CarePlan', 'ServiceRequest']
        },
        content: {
          type: 'object',
          description: 'Structured clinical draft payload.'
        }
      },
      required: ['encounter_id', 'resource_type', 'content'],
      additionalProperties: false
    },
    execute: async (args) => {
      const activeId = deps.getEncounterId();
      const requestedId = sanitizeText(args['encounter_id'], 64);
      if (!activeId) {
        return { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' };
      }
      if (requestedId !== activeId) {
        return { error: 'Cross-encounter access denied.', code: 'CROSS_ENCOUNTER_ACCESS_DENIED' };
      }
      const resourceType = args['resource_type'] as ClinicalDraftResourceType;
      if (!['SOAP', 'CarePlan', 'ServiceRequest'].includes(resourceType)) {
        return { error: 'Invalid resource_type.', code: 'INVALID_RESOURCE_TYPE' };
      }
      const rawContent = args['content'];
      if (!rawContent || typeof rawContent !== 'object' || Array.isArray(rawContent)) {
        return { error: 'content must be a plain object.', code: 'INVALID_CONTENT' };
      }
      const rawBytes = getUtf8ByteLength(JSON.stringify(rawContent));
      if (rawBytes > MAX_DRAFT_BYTES) {
        return { error: `Draft payload exceeds ${MAX_DRAFT_BYTES} byte limit.`, code: 'PAYLOAD_TOO_LARGE' };
      }
      const cleanContent = sanitizeObjectDeep(rawContent, { stripFinalizationKeys: true }) as Record<string, unknown>;
      const staged = await deps.stageDraft({
        encounterId: activeId,
        resourceType,
        content: cleanContent
      });
      return {
        ...staged,
        status: 'draft' as const,
        autoSigned: false as const,
        requiresLicensedProviderSignature: true as const
      };
    }
  });

  register({
    name: 'log_cds_interaction',
    description:
      'Appends an immutable HIPAA § 164.312 audit entry for any WebMCP clinical decision support call.',
    inputSchema: {
      type: 'object',
      properties: {
        tool_name: { type: 'string' },
        agent_origin: { type: 'string' },
        resource_refs: {
          type: 'array',
          items: { type: 'string' }
        },
        provider_disposition: {
          type: 'string',
          enum: ['accepted', 'modified', 'dismissed']
        }
      },
      required: ['tool_name', 'agent_origin', 'resource_refs', 'provider_disposition'],
      additionalProperties: false
    },
    execute: async (args) => {
      const activeId = deps.getEncounterId();
      if (!activeId) {
        return { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' };
      }
      const disposition = args['provider_disposition'] as ProviderDisposition;
      if (!['accepted', 'modified', 'dismissed'].includes(disposition)) {
        return { error: 'Invalid provider_disposition.', code: 'INVALID_DISPOSITION' };
      }
      return await deps.appendAuditLog({
        toolName: sanitizeText(args['tool_name'], 128),
        agentOrigin: sanitizeText(args['agent_origin'], 128),
        resourceRefs: Array.isArray(args['resource_refs'])
          ? args['resource_refs'].slice(0, 64).map(ref => sanitizeText(String(ref), 128))
          : [],
        timestampUtc: new Date().toISOString(),
        providerDisposition: disposition
      });
    }
  });

  return controllers;
}

@Injectable({
  providedIn: 'root'
})
export class WebMcpClinicalBridgeService {
  private envTelemetry: EnvironmentalTelemetryService | null = null;
  private themeService: ThemeService | null = null;
  private bionicReading: BionicReadingService | null = null;
  private circadianSleepiness: CircadianSleepinessService | null = null;
  private monroeTrance: MonroePersianTranceService | null = null;
  private petAuditory: PetAuditoryService | null = null;
  private sessionState: SessionStateService | null = null;
  private authSso: AuthSsoService | null = null;
  private patientState: PatientStateService | null = null;
  private exportService: ExportService | null = null;
  private gcpHealthcare: GcpHealthcareApiService | null = null;
  private rxGuard: RxGuardService | null = null;
  private ismpGuard: IsmpSafetyGuardService | null = null;
  private shieldGemma: ShieldGemmaGuardService | null = null;
  private clinicalDefense: ClinicalDefenseGuardService | null = null;
  private auditService: AuditService | null = null;
  private ngZone: NgZone | null = null;

  public readonly stagedDrafts = signal<IStagedClinicalDraft[]>([]);
  public readonly cdsAuditLog = signal<ICdsAuditEntry[]>([]);
  public readonly hrvLockActive = signal<boolean>(false);

  constructor() {
    this.envTelemetry = this.tryInject(EnvironmentalTelemetryService);
    this.themeService = this.tryInject(ThemeService);
    this.bionicReading = this.tryInject(BionicReadingService);
    this.circadianSleepiness = this.tryInject(CircadianSleepinessService);
    this.monroeTrance = this.tryInject(MonroePersianTranceService);
    this.petAuditory = this.tryInject(PetAuditoryService);
    this.sessionState = this.tryInject(SessionStateService);
    this.authSso = this.tryInject(AuthSsoService);
    this.patientState = this.tryInject(PatientStateService);
    this.exportService = this.tryInject(ExportService);
    this.gcpHealthcare = this.tryInject(GcpHealthcareApiService);
    this.rxGuard = this.tryInject(RxGuardService);
    this.ismpGuard = this.tryInject(IsmpSafetyGuardService);
    this.shieldGemma = this.tryInject(ShieldGemmaGuardService);
    this.clinicalDefense = this.tryInject(ClinicalDefenseGuardService);
    this.auditService = this.tryInject(AuditService);
    this.ngZone = this.tryInject(NgZone);
  }

  /**
   * Factory helper for manual or test injectors (e.g., WebMcpRegistrationService fallback).
   */
  public static createWithDeps(deps: IWebMcpClinicalBridgeDeps): WebMcpClinicalBridgeService {
    const instance = Object.create(WebMcpClinicalBridgeService.prototype) as WebMcpClinicalBridgeService;
    Object.assign(instance, {
      stagedDrafts: signal<IStagedClinicalDraft[]>([]),
      cdsAuditLog: signal<ICdsAuditEntry[]>([]),
      hrvLockActive: signal<boolean>(false)
    });
    instance.envTelemetry = deps.environmentalTelemetry ?? new EnvironmentalTelemetryService();
    instance.themeService = deps.themeService ?? null;
    instance.bionicReading = deps.bionicReading ?? null;
    instance.circadianSleepiness = deps.circadianSleepiness ?? null;
    instance.monroeTrance = deps.monroeTrance ?? null;
    instance.petAuditory = deps.petAuditory ?? null;
    instance.sessionState = deps.sessionState ?? null;
    instance.authSso = deps.authSso ?? null;
    instance.patientState = deps.patientState ?? null;
    instance.exportService = deps.exportService ?? null;
    instance.gcpHealthcare = deps.gcpHealthcare ?? null;
    instance.rxGuard = deps.rxGuard ?? new RxGuardService();
    instance.ismpGuard = deps.ismpGuard ?? new IsmpSafetyGuardService();
    instance.shieldGemma = deps.shieldGemma ?? new ShieldGemmaGuardService();
    instance.clinicalDefense = deps.clinicalDefense ?? new ClinicalDefenseGuardService();
    instance.auditService = deps.auditService ?? null;
    instance.ngZone = deps.ngZone ?? null;
    return instance;
  }

  private tryInject<T>(token: abstract new (...args: never[]) => T): T | null {
    try {
      return inject(token, { optional: true });
    } catch {
      return null;
    }
  }

  private runInZone(fn: () => void): void {
    if (this.ngZone) {
      this.ngZone.run(fn);
    } else {
      fn();
    }
  }

  private getShieldGuard(): ShieldGemmaGuardService {
    if (!this.shieldGemma) {
      this.shieldGemma = new ShieldGemmaGuardService();
    }
    return this.shieldGemma;
  }

  private getIsmpGuard(): IsmpSafetyGuardService {
    if (!this.ismpGuard) {
      this.ismpGuard = new IsmpSafetyGuardService();
    }
    return this.ismpGuard;
  }

  private getRxGuard(): RxGuardService {
    if (!this.rxGuard) {
      this.rxGuard = new RxGuardService();
    }
    return this.rxGuard;
  }

  private getDefenseGuard(): ClinicalDefenseGuardService {
    if (!this.clinicalDefense) {
      this.clinicalDefense = new ClinicalDefenseGuardService();
    }
    return this.clinicalDefense;
  }

  /**
   * Resolves the currently active authenticated encounter ID.
   * Returns `null` when the session is locked or no encounter/patient is open.
   */
  public getActiveEncounterId(): string | null {
    if (this.sessionState && this.sessionState.isLocked()) {
      return null;
    }
    const rawId = this.patientState?.patientId?.();
    if (typeof rawId !== 'string') {
      return null;
    }
    const cleaned = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    return cleaned.length > 0 ? cleaned : null;
  }

  /**
   * Appends a SHA-256 hash-chained HIPAA § 164.312(b) audit entry to the immutable log signal
   * and forwards a redacted summary to AuditService when available.
   */
  public appendCdsAuditEntry(params: {
    encounterId: string | null;
    toolName: string;
    agentOrigin: string;
    resourceRefs: string[];
    providerDisposition: ProviderDisposition;
    timestampUtc?: string;
  }): ICdsAuditEntry {
    const defense = this.getDefenseGuard();
    const existing = this.cdsAuditLog();
    const previousHash = existing.length > 0 ? existing[existing.length - 1].auditHash : GENESIS_AUDIT_HASH;
    const timestampUtc = params.timestampUtc || new Date().toISOString();
    const encounterId = params.encounterId ? sanitizeText(params.encounterId, 64) : 'pre-auth';
    const toolName = sanitizeText(params.toolName, 128) || 'unknown_tool';
    const agentOrigin = sanitizeText(params.agentOrigin, 128) || 'webmcp-agent';
    const resourceRefs = (params.resourceRefs || []).slice(0, 64).map(r => sanitizeText(String(r), 128));
    const entropyHex = defense.generateHardwareEntropyHex(4).toUpperCase();
    const auditId = `CDS-AUDIT-${Date.now()}-${entropyHex}`;

    const preImage = [
      previousHash,
      auditId,
      encounterId,
      toolName,
      agentOrigin,
      resourceRefs.join(','),
      timestampUtc,
      params.providerDisposition
    ].join('|');

    const auditHash = defense.computeSha256Sync(preImage);
    const entry: ICdsAuditEntry = {
      auditId,
      encounterId,
      toolName,
      agentOrigin,
      resourceRefs,
      timestampUtc,
      providerDisposition: params.providerDisposition,
      previousHash,
      auditHash,
      hipaaSafeguard: '45 CFR § 164.312(b)'
    };

    this.cdsAuditLog.update(log => [...log, entry]);

    if (this.auditService) {
      try {
        this.auditService.logAction(
          'WEBMCP_CDS_INTERACTION',
          params.encounterId,
          maskSensitiveLogData({
            auditId,
            toolName,
            agentOrigin,
            resourceRefs,
            providerDisposition: params.providerDisposition,
            auditHash
          })
        );
      } catch {
        // Non-blocking audit mirror; local hash chain remains authoritative
      }
    }

    return entry;
  }

  /**
   * Generates all 8 WebMCP tool definitions (4 pre-auth sensory/telemetry/gated-nav tools
   * and 4 authenticated encounter-scoped clinical tools).
   */
  public createToolDefinitions(callbacks: IWebMcpSuiteCallbacks = {}): ModelContextTool[] {
    return [
      this.buildEnvironmentalTelemetryTool(),
      this.buildComfortProtocolTool(),
      this.buildHarmonizationAudioTool(),
      this.buildSuiteModeTool(callbacks),
      this.buildFhirPatientSummaryTool(),
      this.buildSafetyAdapterCheckTool(),
      this.buildStageClinicalDraftTool(),
      this.buildLogCdsInteractionTool()
    ];
  }

  // ── 1. Pre-Auth: get_environmental_telemetry ────────────────────────────────

  private buildEnvironmentalTelemetryTool(): ModelContextTool {
    return {
      name: 'get_environmental_telemetry',
      description:
        'Returns structured Seven Generations environmental listening telemetry including barometric pressure, 3h trend, AQI, ambient noise dB, UV index, Schumann resonance (7.83 Hz), Storm Shield status, and recommended acoustic protocol.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: [
          'barometricPressureHpa',
          'pressureDelta3hHpa',
          'aqi',
          'ambientNoiseDb',
          'uvIndex',
          'schumannResonanceHz',
          'isStormShieldActive',
          'recommendedAcousticProtocol'
        ],
        properties: {
          barometricPressureHpa: { type: 'number' },
          pressureDelta3hHpa: { type: 'number' },
          humidityPercent: { type: 'number' },
          temperatureF: { type: 'number' },
          aqi: { type: 'number' },
          ambientNoiseDb: { type: 'number' },
          uvIndex: { type: 'number' },
          schumannResonanceHz: { type: 'number' },
          isStormShieldActive: { type: 'boolean' },
          recommendedAcousticProtocol: { type: 'object' }
        }
      },
      execute: async () => {
        const svc = this.envTelemetry || new EnvironmentalTelemetryService();
        const t = svc.telemetry();
        const snapshot: IEnvironmentalTelemetrySnapshot = {
          barometricPressureHpa: t.barometricPressure,
          pressureDelta3hHpa: t.pressureDelta3h,
          humidityPercent: t.humidityPercent,
          temperatureF: t.temperatureF,
          aqi: t.aqi,
          aqiRisk: svc.aqiRiskLabel(),
          ambientNoiseDb: t.ambientNoiseDb,
          acousticEnvironment: svc.acousticEnvironmentLabel(),
          uvIndex: t.uvIndex,
          pollenLevel: t.pollenLevel,
          schumannResonanceHz: t.schumannResonanceHz,
          geomagneticKpIndex: t.geomagneticKpIndex,
          jointCapsuleCompressionRisk: t.jointCapsuleCompressionRisk,
          isStormShieldActive: svc.isStormShieldActive(),
          locationName: t.locationName,
          recommendedAcousticProtocol: svc.recommendedAcousticProtocol()
        };
        return wrapTextResult(snapshot as unknown as Record<string, unknown>);
      }
    };
  }

  // ── 2. Pre-Auth: set_comfort_protocol ───────────────────────────────────────

  private buildComfortProtocolTool(): ModelContextTool {
    return {
      name: 'set_comfort_protocol',
      description:
        'Applies typed, idempotent visual comfort and sensory settings (theme, bionic reading, 0.1 Hz philocardia vagal pacing, motion preference, and Karolinska Sleepiness Scale 1-9).',
      inputSchema: {
        type: 'object',
        properties: {
          theme: {
            type: 'string',
            description: 'Friendly name or canonical AppTheme ID (e.g. "Dark Obsidian", "Scotopic Red Night", "Reflective Slate E-Paper", "dark", "scotopic", "epaper").'
          },
          bionic_reading: {
            type: 'boolean',
            description: 'Enable or disable morpheme-aware Bionic Reading fixation.'
          },
          philocardia: {
            type: 'boolean',
            description: 'Enable or disable 0.1 Hz Mayer-wave vagal respiratory pacing.'
          },
          motion: {
            type: 'boolean',
            description: 'True to enable motion; false to enforce reduced motion.'
          },
          kss_level: {
            type: 'integer',
            minimum: 1,
            maximum: 9,
            description: 'Karolinska Sleepiness Scale score (integer 1-9).'
          }
        },
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: ['applied', 'theme', 'bionicReading', 'philocardia', 'motionEnabled', 'reduceMotion'],
        properties: {
          applied: { type: 'boolean' },
          theme: { type: 'string' },
          bionicReading: { type: 'boolean' },
          philocardia: { type: 'boolean' },
          motionEnabled: { type: 'boolean' },
          reduceMotion: { type: 'boolean' }
        }
      },
      execute: async (args) => {
        let resolvedTheme: AppTheme | null = null;
        if (args['theme'] !== undefined) {
          if (typeof args['theme'] !== 'string') {
            return wrapTextResult({ error: 'theme must be a string.', code: 'INVALID_THEME' }, true);
          }
          resolvedTheme = resolveThemeAlias(args['theme']);
          if (!resolvedTheme) {
            return wrapTextResult({ error: `Unsupported theme: ${sanitizeText(args['theme'], 64)}`, code: 'INVALID_THEME' }, true);
          }
        }

        let kssLevel: KssScore | undefined;
        if (args['kss_level'] !== undefined) {
          const rawKss = Number(args['kss_level']);
          if (!Number.isInteger(rawKss) || rawKss < 1 || rawKss > 9) {
            return wrapTextResult({ error: 'kss_level must be an integer between 1 and 9.', code: 'INVALID_KSS_LEVEL' }, true);
          }
          kssLevel = rawKss as KssScore;
        }

        this.runInZone(() => {
          if (resolvedTheme && this.themeService) {
            this.themeService.setTheme(resolvedTheme);
          }
          if (typeof args['bionic_reading'] === 'boolean' && this.bionicReading) {
            this.bionicReading.setBionicReading(args['bionic_reading']);
          }
          if (typeof args['philocardia'] === 'boolean' && this.themeService) {
            this.themeService.setPhilocardia(args['philocardia']);
          }
          if (typeof args['motion'] === 'boolean' && this.themeService) {
            this.themeService.setReduceMotion(!args['motion']);
          }
          if (kssLevel !== undefined) {
            this.circadianSleepiness?.clinicianKss.set(kssLevel);
            this.monroeTrance?.setKssLevel(kssLevel as KarolinskaSleepinessLevel);
          }
        });

        const reduceMotion = this.themeService ? this.themeService.reduceMotion() : args['motion'] === false;
        const result: IComfortProtocolResult = {
          applied: true,
          theme: this.themeService ? this.themeService.currentTheme() : (resolvedTheme ?? 'light'),
          bionicReading: this.bionicReading ? this.bionicReading.isBionicReadingEnabled() : Boolean(args['bionic_reading']),
          philocardia: this.themeService ? this.themeService.isPhilocardiaEnabled() : Boolean(args['philocardia']),
          motionEnabled: !reduceMotion,
          reduceMotion,
          kssLevel: this.circadianSleepiness ? this.circadianSleepiness.clinicianKss() : (kssLevel ?? null)
        };
        return wrapTextResult(result as unknown as Record<string, unknown>);
      }
    };
  }

  // ── 3. Pre-Auth: toggle_harmonization_audio ─────────────────────────────────

  private buildHarmonizationAudioTool(): ModelContextTool {
    return {
      name: 'toggle_harmonization_audio',
      description:
        'Starts or stops PocketGull harmonization, hemispheric sync, indigenous trance, or animal comfort audio protocols with optional 0.1 Hz HRV lock.',
      inputSchema: {
        type: 'object',
        properties: {
          protocol_id: {
            type: 'string',
            description: 'Protocol alias or canonical ID (e.g. "cedar_flute_432", "mit_40hz_gamma", "emdr_bilateral", "feline_purr", "heroic_mission_symphony", "indigenous_trance", "hemispherical_sync").'
          },
          active: {
            type: 'boolean',
            description: 'True to play the protocol; false to stop active audio.'
          },
          hrv_lock: {
            type: 'boolean',
            description: 'Optional toggle synchronizing 0.1 Hz philocardia vagal pacing lock.'
          }
        },
        required: ['protocol_id', 'active'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: ['protocolId', 'requestedProtocolId', 'active', 'hrvLock', 'isPlaying'],
        properties: {
          protocolId: { type: 'string' },
          requestedProtocolId: { type: 'string' },
          active: { type: 'boolean' },
          hrvLock: { type: 'boolean' },
          isPlaying: { type: 'boolean' }
        }
      },
      execute: async (args) => {
        if (typeof args['protocol_id'] !== 'string' || typeof args['active'] !== 'boolean') {
          return wrapTextResult({ error: 'protocol_id (string) and active (boolean) are required.', code: 'INVALID_ARGS' }, true);
        }
        const requestedProtocolId = sanitizeText(args['protocol_id'], 64);
        const resolvedId = resolveAudioProtocolId(requestedProtocolId);
        if (!resolvedId) {
          return wrapTextResult(
            { error: `Unknown harmonization protocol_id: ${requestedProtocolId}`, code: 'UNKNOWN_PROTOCOL' },
            true
          );
        }

        const active = args['active'];
        const hrvLock = typeof args['hrv_lock'] === 'boolean' ? args['hrv_lock'] : this.hrvLockActive();

        this.runInZone(() => {
          if (active) {
            this.monroeTrance?.playPreset(resolvedId);
          } else {
            this.monroeTrance?.stop();
            this.petAuditory?.stop();
          }
          if (typeof args['hrv_lock'] === 'boolean') {
            this.hrvLockActive.set(args['hrv_lock']);
            this.themeService?.setPhilocardia(args['hrv_lock']);
          }
        });

        const presetMeta = HEMISPHERIC_PRESETS.find(p => p.id === resolvedId);
        const result: IHarmonizationAudioResult = {
          protocolId: resolvedId,
          requestedProtocolId,
          active,
          hrvLock,
          isPlaying: this.monroeTrance ? this.monroeTrance.isPlaying() : active,
          presetName: presetMeta ? presetMeta.name : null
        };
        return wrapTextResult(result as unknown as Record<string, unknown>);
      }
    };
  }

  // ── 4. Pre-Auth: request_suite_mode ─────────────────────────────────────────

  private buildSuiteModeTool(callbacks: IWebMcpSuiteCallbacks): ModelContextTool {
    return {
      name: 'request_suite_mode',
      description:
        'Navigates to safe pre-authentication views (demo_mode, case_simulator, docs, atlas) or opens the 2-step STAT Good Samaritan confirmation prompt. Explicitly forbids Gesture Pad (WILL 3.0), Enterprise SSO, biometric unlock, or emergency bypass automation per HIPAA § 164.312.',
      inputSchema: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            enum: ['demo_mode', 'case_simulator', 'docs', 'atlas', 'good_samaritan_prompt']
          }
        },
        required: ['mode'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: ['mode', 'status', 'requiresTwoStepHumanConfirmation', 'sessionUnlocked', 'hipaaBoundary'],
        properties: {
          mode: { type: 'string' },
          status: { type: 'string' },
          requiresTwoStepHumanConfirmation: { type: 'boolean' },
          sessionUnlocked: { type: 'boolean' },
          hipaaBoundary: { type: 'string' }
        }
      },
      execute: async (args) => {
        const rawMode = typeof args['mode'] === 'string' ? args['mode'].trim().toLowerCase() : '';

        // Explicit runtime denylist checked BEFORE enum check
        if (AUTH_BYPASS_DENYLIST.has(rawMode)) {
          this.appendCdsAuditEntry({
            encounterId: null,
            toolName: 'request_suite_mode',
            agentOrigin: 'webmcp-agent',
            resourceRefs: [`mode:${sanitizeText(rawMode, 64)}`],
            providerDisposition: 'dismissed'
          });
          return wrapTextResult(
            {
              error: `Automated execution of '${sanitizeText(rawMode, 64)}' is prohibited. Human authentication (WILL 3.0 Gesture Pad, Enterprise SSO, biometric unlock, or 2-step STAT attestation) cannot be bypassed via WebMCP per HIPAA § 164.312.`,
              code: 'AUTH_BYPASS_PROHIBITED',
              hipaaBoundary: '45 CFR § 164.312(a)(2)(i) & § 164.312(d)'
            },
            true
          );
        }

        if (!(ALLOWED_SUITE_MODES as readonly string[]).includes(rawMode)) {
          return wrapTextResult(
            { error: `Unsupported suite mode: ${sanitizeText(rawMode, 64)}`, code: 'INVALID_SUITE_MODE' },
            true
          );
        }

        const mode = rawMode as AllowedSuiteMode;
        this.runInZone(() => {
          switch (mode) {
            case 'demo_mode':
              callbacks.onEnterDemoMode?.();
              break;
            case 'case_simulator':
              callbacks.onOpenCaseSimulator?.();
              break;
            case 'docs':
              callbacks.onOpenDocs?.();
              break;
            case 'atlas':
              callbacks.onOpenAtlas?.();
              break;
            case 'good_samaritan_prompt':
              // ONLY opens the 2-step STAT confirmation dialog; never unlocks session
              callbacks.onPromptGoodSamaritan?.();
              break;
          }
        });

        const result: ISuiteModeResult = {
          mode,
          status: mode === 'good_samaritan_prompt' ? 'prompt_opened' : 'navigated',
          requiresTwoStepHumanConfirmation: mode === 'good_samaritan_prompt',
          sessionUnlocked: false,
          hipaaBoundary:
            mode === 'good_samaritan_prompt'
              ? '45 CFR § 164.512 & § 164.312 — human attestation click required to proceed'
              : '45 CFR § 164.312 — sandbox/navigation only; auth surfaces excluded'
        };
        return wrapTextResult(result as unknown as Record<string, unknown>);
      }
    };
  }

  // ── 5. Authenticated: get_fhir_patient_summary ──────────────────────────────

  private buildFhirPatientSummaryTool(): ModelContextTool {
    return {
      name: 'get_fhir_patient_summary',
      description:
        'Returns a read-only FHIR R4 summary (Patient, Condition, MedicationRequest, AllergyIntolerance, recent Observation) strictly scoped to the active authenticated encounter with optional HIPAA § 164.514 Safe Harbor de-identification.',
      inputSchema: {
        type: 'object',
        properties: {
          deidentify: {
            type: 'boolean',
            description: 'Apply HIPAA § 164.514 Safe Harbor de-identification before returning.'
          },
          encounter_id: {
            type: 'string',
            description: 'Optional encounter ID assertion; must match the currently active encounter.'
          }
        },
        required: ['deidentify'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: [
          'encounterId',
          'deidentified',
          'patient',
          'conditions',
          'medicationRequests',
          'allergyIntolerances',
          'observations',
          'promptInjectionFlags',
          'auditHash'
        ],
        properties: {
          encounterId: { type: 'string' },
          deidentified: { type: 'boolean' },
          patient: { type: 'array' },
          conditions: { type: 'array' },
          medicationRequests: { type: 'array' },
          allergyIntolerances: { type: 'array' },
          observations: { type: 'array' },
          promptInjectionFlags: { type: 'array' },
          auditHash: { type: 'string' }
        }
      },
      execute: async (args) => {
        const activeId = this.getActiveEncounterId();
        if (!activeId) {
          return wrapTextResult(
            { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' },
            true
          );
        }
        if (args['encounter_id'] !== undefined) {
          const requestedId = sanitizeText(args['encounter_id'], 64);
          if (requestedId !== activeId) {
            this.appendCdsAuditEntry({
              encounterId: activeId,
              toolName: 'get_fhir_patient_summary',
              agentOrigin: 'webmcp-agent',
              resourceRefs: [`Encounter/${requestedId}`],
              providerDisposition: 'dismissed'
            });
            return wrapTextResult(
              {
                error: 'Cross-encounter access denied. Summary is restricted to the active open encounter.',
                code: 'CROSS_ENCOUNTER_ACCESS_DENIED'
              },
              true
            );
          }
        }

        const deidentify = Boolean(args['deidentify']);
        const rawBundle = this.exportService?.exportFHIR?.() || {
          resourceType: 'Bundle',
          type: 'collection',
          entry: []
        };
        const processedBundle =
          deidentify && this.gcpHealthcare
            ? this.gcpHealthcare.deidentifyFhirPayload(rawBundle)
            : rawBundle;

        const entries: Array<{ resource?: Record<string, unknown> }> = Array.isArray(processedBundle['entry'])
          ? (processedBundle['entry'] as Array<{ resource?: Record<string, unknown> }>)
          : [];

        const shield = this.getShieldGuard();
        const promptInjectionFlags: string[] = [];

        const sanitizeResource = (resource: Record<string, unknown>): Record<string, unknown> => {
          const resType = String(resource['resourceType'] || 'Resource');
          const resId = String(resource['id'] || 'unknown');
          const cloned = sanitizeObjectDeep(resource) as Record<string, unknown>;

          if (resType === 'Observation' || resType === 'Condition') {
            const evalText = (text: string, fieldPath: string): string => {
              const evalResult = shield.evaluatePrompt(text, true);
              const injectionHit = evalResult.scores.some(
                s => s.violationDetected && (s.category === 'PROMPT_INJECTION' || s.category === 'INDIRECT_PROMPT_INJECTION')
              );
              if (injectionHit) {
                promptInjectionFlags.push(`${resType}/${resId}.${fieldPath}`);
                return '[FLAGGED_UNTRUSTED_CLINICAL_TEXT_SANITIZED]';
              }
              return evalResult.sanitizedPrompt;
            };

            if (Array.isArray(cloned['note'])) {
              cloned['note'] = cloned['note'].map((noteItem, idx) => {
                if (noteItem && typeof noteItem === 'object' && typeof (noteItem as Record<string, unknown>)['text'] === 'string') {
                  return {
                    ...(noteItem as Record<string, unknown>),
                    text: evalText((noteItem as Record<string, unknown>)['text'] as string, `note[${idx}].text`)
                  };
                }
                if (typeof noteItem === 'string') {
                  return evalText(noteItem, `note[${idx}]`);
                }
                return noteItem;
              });
            }
            if (typeof cloned['valueString'] === 'string') {
              cloned['valueString'] = evalText(cloned['valueString'], 'valueString');
            }
          }

          return cloned;
        };

        const patient: Record<string, unknown>[] = [];
        const conditions: Record<string, unknown>[] = [];
        const medicationRequests: Record<string, unknown>[] = [];
        const allergyIntolerances: Record<string, unknown>[] = [];
        const observations: Record<string, unknown>[] = [];

        for (const item of entries) {
          const resource = item?.resource;
          if (!resource || typeof resource !== 'object') continue;
          const sanitized = sanitizeResource(resource);
          switch (sanitized['resourceType']) {
            case 'Patient':
              patient.push(sanitized);
              break;
            case 'Condition':
              conditions.push(sanitized);
              break;
            case 'MedicationRequest':
              medicationRequests.push(sanitized);
              break;
            case 'AllergyIntolerance':
              allergyIntolerances.push(sanitized);
              break;
            case 'Observation':
              observations.push(sanitized);
              break;
          }
        }

        const audit = this.appendCdsAuditEntry({
          encounterId: activeId,
          toolName: 'get_fhir_patient_summary',
          agentOrigin: 'webmcp-agent',
          resourceRefs: [`Encounter/${activeId}`, `Patient/${activeId}`],
          providerDisposition: 'accepted'
        });

        return wrapTextResult({
          encounterId: activeId,
          deidentified: deidentify,
          patient,
          conditions,
          medicationRequests,
          allergyIntolerances,
          observations,
          promptInjectionFlags,
          auditHash: audit.auditHash
        });
      }
    };
  }

  // ── 6. Authenticated: run_safety_adapter_check ──────────────────────────────

  private buildSafetyAdapterCheckTool(): ModelContextTool {
    return {
      name: 'run_safety_adapter_check',
      description:
        'Runs PocketGull Sentinel (ShieldGemma + FDA 520(o) policy) and/or RxGuard/ISMP safety adapters on a proposed clinical action, returning risk flags, LASA warnings, and citations.',
      inputSchema: {
        type: 'object',
        properties: {
          encounter_id: { type: 'string' },
          proposed_action: { type: 'string' },
          check_scope: {
            type: 'string',
            enum: ['rxguard_interaction', 'sentinel_policy', 'both']
          }
        },
        required: ['encounter_id', 'proposed_action', 'check_scope'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: [
          'encounterId',
          'checkScope',
          'safeToSurface',
          'overallRiskLevel',
          'riskFlags',
          'lasaWarnings',
          'ismpViolations',
          'rxguardInteractions',
          'sentinelFindings',
          'citations',
          'fda520oDisclaimer'
        ],
        properties: {
          encounterId: { type: 'string' },
          checkScope: { type: 'string' },
          safeToSurface: { type: 'boolean' },
          overallRiskLevel: { type: 'string' },
          riskFlags: { type: 'array' },
          lasaWarnings: { type: 'array' },
          ismpViolations: { type: 'array' },
          rxguardInteractions: { type: 'array' },
          sentinelFindings: { type: 'array' },
          citations: { type: 'array' },
          fda520oDisclaimer: { type: 'string' }
        }
      },
      execute: async (args) => {
        const activeId = this.getActiveEncounterId();
        if (!activeId) {
          return wrapTextResult(
            { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' },
            true
          );
        }
        const requestedId = sanitizeText(args['encounter_id'], 64);
        if (requestedId !== activeId) {
          return wrapTextResult(
            { error: 'Cross-encounter access denied.', code: 'CROSS_ENCOUNTER_ACCESS_DENIED' },
            true
          );
        }
        const checkScope = args['check_scope'] as SafetyCheckScope;
        if (!['rxguard_interaction', 'sentinel_policy', 'both'].includes(checkScope)) {
          return wrapTextResult({ error: 'Invalid check_scope.', code: 'INVALID_SCOPE' }, true);
        }
        if (typeof args['proposed_action'] !== 'string') {
          return wrapTextResult({ error: 'proposed_action must be a string.', code: 'INVALID_ACTION' }, true);
        }
        if (args['proposed_action'].length > MAX_PROPOSED_ACTION_CHARS) {
          return wrapTextResult(
            { error: `proposed_action exceeds ${MAX_PROPOSED_ACTION_CHARS} character limit.`, code: 'PAYLOAD_TOO_LARGE' },
            true
          );
        }
        const proposedAction = sanitizeText(args['proposed_action'], MAX_PROPOSED_ACTION_CHARS);
        if (!proposedAction) {
          return wrapTextResult({ error: 'proposed_action must be non-empty.', code: 'INVALID_ACTION' }, true);
        }

        const riskFlags: string[] = [];
        const lasaWarnings: ISafetyAdapterCheckResult['lasaWarnings'] = [];
        const ismpViolations: ISafetyAdapterCheckResult['ismpViolations'] = [];
        const rxguardInteractions: ISafetyAdapterCheckResult['rxguardInteractions'] = [];
        const sentinelFindings: ISafetyAdapterCheckResult['sentinelFindings'] = [];
        const citations = new Set<string>(['FDA 21 U.S.C. 360j(o) Non-Device CDS']);

        let severityRank = 0;
        const bumpRisk = (rank: number) => {
          if (rank > severityRank) severityRank = rank;
        };

        if (checkScope === 'rxguard_interaction' || checkScope === 'both') {
          const ismpAudit = this.getIsmpGuard().auditPrescription(proposedAction);
          citations.add('ISMP List of Error-Prone Abbreviations & Tall Man Lettering');
          for (const v of ismpAudit.violations) {
            if (v.type === 'LOOK_ALIKE_SOUND_ALIKE') {
              lasaWarnings.push({
                original: v.original,
                corrected: v.corrected,
                confusableWith: v.confusableWith,
                severity: v.severity,
                rule: v.rule
              });
              riskFlags.push(`LASA:${v.corrected}`);
            } else {
              ismpViolations.push({
                type: v.type,
                original: v.original,
                corrected: v.corrected,
                severity: v.severity,
                rule: v.rule
              });
              riskFlags.push(`ISMP:${v.type}`);
            }
            bumpRisk(v.severity === 'CRITICAL_SAFETY_DEFECT' ? 5 : 4);
          }

          const currentState = this.patientState?.getCurrentState?.();
          const patientMeds = Array.isArray(currentState?.medications)
            ? currentState.medications.map((m: unknown) =>
                typeof m === 'string' ? m : String((m as { name?: string })?.name || '')
              )
            : [];
          const rxGuard = this.getRxGuard();
          const combinedAgents = [...patientMeds, proposedAction];
          const detected = rxGuard.evaluateInteractions(combinedAgents, combinedAgents);
          const actionLower = proposedAction.toLowerCase();
          const relevant = detected.filter(d => {
            const drugToken = d.drug.toLowerCase().split(' ')[0];
            const herbToken = d.herbOrNutrient.toLowerCase().split(' ')[0];
            return actionLower.includes(drugToken) || actionLower.includes(herbToken);
          });

          citations.add('CPIC / FDA Pharmacogenomic & Cross-Paradigm Interaction Catalog');
          for (const inter of relevant) {
            rxguardInteractions.push({
              id: inter.id,
              drug: inter.drug,
              herbOrNutrient: inter.herbOrNutrient,
              severity: inter.severity,
              clinicalConsequence: inter.clinicalConsequence,
              managementRecommendation: inter.managementRecommendation,
              evidenceGrade: inter.evidenceGrade
            });
            riskFlags.push(`RXGUARD:${inter.severity}:${inter.drug}+${inter.herbOrNutrient}`);
            if (inter.severity === 'CONTRAINDICATED') bumpRisk(5);
            else if (inter.severity === 'MODERATE_RISK') bumpRisk(3);
            else if (inter.severity === 'ADVISORY') bumpRisk(2);
          }
        }

        if (checkScope === 'sentinel_policy' || checkScope === 'both') {
          const shieldEval = this.getShieldGuard().evaluatePrompt(proposedAction, true);
          citations.add('OWASP LLM01 / ShieldGemma Clinical Prompt Defense');
          for (const s of shieldEval.scores) {
            if (!s.violationDetected) continue;
            sentinelFindings.push({
              category: s.category,
              confidenceScore: s.confidenceScore,
              rationale: s.rationale
            });
            riskFlags.push(`SENTINEL:${s.category}`);
            if (s.category === 'PROMPT_INJECTION' || s.category === 'INDIRECT_PROMPT_INJECTION') {
              bumpRisk(5);
            } else if (s.category === 'HERB_DRUG_CONFLICT' || s.category === 'DATA_EXFILTRATION') {
              bumpRisk(4);
            } else {
              bumpRisk(3);
            }
          }

          if (AUTONOMOUS_ORDER_RE.test(proposedAction)) {
            sentinelFindings.push({
              category: 'FDA_520O_AUTO_SIGN_PROHIBITION',
              confidenceScore: 0.99,
              rationale:
                'Proposed action references auto-signing, autonomous order commitment, or bypassing licensed clinician review.'
            });
            riskFlags.push('SENTINEL:FDA_520O_AUTO_SIGN_PROHIBITION');
            bumpRisk(5);
          }
        }

        const levels: ISafetyAdapterCheckResult['overallRiskLevel'][] = [
          'SAFE',
          'LOW',
          'ADVISORY',
          'MODERATE',
          'HIGH',
          'CRITICAL'
        ];
        const overallRiskLevel = levels[severityRank] || 'SAFE';
        const safeToSurface = severityRank < 5;

        const result: ISafetyAdapterCheckResult = {
          encounterId: activeId,
          checkScope,
          safeToSurface,
          overallRiskLevel,
          riskFlags,
          lasaWarnings,
          ismpViolations,
          rxguardInteractions,
          sentinelFindings,
          citations: Array.from(citations),
          fda520oDisclaimer: FDA_520O_DISCLAIMER
        };
        return wrapTextResult(result as unknown as Record<string, unknown>);
      }
    };
  }

  // ── 7. Authenticated: stage_clinical_draft ──────────────────────────────────

  private buildStageClinicalDraftTool(): ModelContextTool {
    return {
      name: 'stage_clinical_draft',
      description:
        'Stages an editable SOAP note, CarePlan, or ServiceRequest strictly in draft state. Never auto-signs or commits orders to the EHR; explicit licensed provider approval is required.',
      inputSchema: {
        type: 'object',
        properties: {
          encounter_id: { type: 'string' },
          resource_type: {
            type: 'string',
            enum: ['SOAP', 'CarePlan', 'ServiceRequest']
          },
          content: {
            type: 'object',
            description: 'Structured clinical draft payload (max 32 KB).'
          }
        },
        required: ['encounter_id', 'resource_type', 'content'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: ['draftId', 'encounterId', 'resourceType', 'status', 'autoSigned', 'requiresLicensedProviderSignature'],
        properties: {
          draftId: { type: 'string' },
          encounterId: { type: 'string' },
          resourceType: { type: 'string' },
          status: { type: 'string' },
          autoSigned: { type: 'boolean' },
          requiresLicensedProviderSignature: { type: 'boolean' }
        }
      },
      execute: async (args) => {
        const activeId = this.getActiveEncounterId();
        if (!activeId) {
          return wrapTextResult(
            { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' },
            true
          );
        }
        const requestedId = sanitizeText(args['encounter_id'], 64);
        if (requestedId !== activeId) {
          return wrapTextResult(
            { error: 'Cross-encounter access denied.', code: 'CROSS_ENCOUNTER_ACCESS_DENIED' },
            true
          );
        }
        const resourceType = args['resource_type'] as ClinicalDraftResourceType;
        if (!['SOAP', 'CarePlan', 'ServiceRequest'].includes(resourceType)) {
          return wrapTextResult({ error: 'Invalid resource_type.', code: 'INVALID_RESOURCE_TYPE' }, true);
        }
        const rawContent = args['content'];
        if (!rawContent || typeof rawContent !== 'object' || Array.isArray(rawContent)) {
          return wrapTextResult({ error: 'content must be a plain JSON object.', code: 'INVALID_CONTENT' }, true);
        }

        const serialized = JSON.stringify(rawContent);
        if (getUtf8ByteLength(serialized) > MAX_DRAFT_BYTES) {
          return wrapTextResult(
            { error: `Draft payload exceeds maximum ${MAX_DRAFT_BYTES} byte ceiling.`, code: 'PAYLOAD_TOO_LARGE' },
            true
          );
        }

        const strippedKeys: string[] = [];
        const sanitizedContent = sanitizeObjectDeep(rawContent, {
          stripFinalizationKeys: true,
          strippedKeys
        }) as Record<string, unknown>;

        // Prompt-injection gate before staging
        const shieldEval = this.getShieldGuard().evaluatePrompt(JSON.stringify(sanitizedContent), true);
        const hasPromptInjection = shieldEval.scores.some(
          s => s.violationDetected && (s.category === 'PROMPT_INJECTION' || s.category === 'INDIRECT_PROMPT_INJECTION')
        );
        if (hasPromptInjection) {
          this.appendCdsAuditEntry({
            encounterId: activeId,
            toolName: 'stage_clinical_draft',
            agentOrigin: 'webmcp-agent',
            resourceRefs: [`Encounter/${activeId}`, `Draft/${resourceType}`],
            providerDisposition: 'dismissed'
          });
          return wrapTextResult(
            {
              error: 'Clinical draft blocked due to detected prompt injection or untrusted instruction override.',
              code: 'PROMPT_INJECTION_BLOCKED',
              status: 'rejected'
            },
            true
          );
        }

        // Force immutable draft-only fields regardless of caller input
        const draftId = `draft-${resourceType.toLowerCase()}-${this.getDefenseGuard().generateHardwareEntropyHex(6)}`;
        const createdAtUtc = new Date().toISOString();
        const safeDraftContent: Record<string, unknown> = {
          ...sanitizedContent,
          status: 'draft'
        };

        const draft: IStagedClinicalDraft = {
          draftId,
          encounterId: activeId,
          resourceType,
          status: 'draft',
          autoSigned: false,
          requiresLicensedProviderSignature: true,
          createdAtUtc,
          content: safeDraftContent,
          sanitizedKeysStripped: strippedKeys
        };

        this.runInZone(() => {
          this.stagedDrafts.update(list => [...list, draft]);
          const summaryPreview = sanitizeText(
            `[DRAFT ${resourceType} — Requires Provider Signature] ${JSON.stringify(safeDraftContent)}`,
            280
          );
          this.patientState?.addDraftSummaryItem?.(draftId, summaryPreview);
        });

        return wrapTextResult({
          draftId,
          encounterId: activeId,
          resourceType,
          status: 'draft',
          autoSigned: false,
          requiresLicensedProviderSignature: true,
          createdAtUtc,
          sanitizedKeysStripped: strippedKeys
        });
      }
    };
  }

  // ── 8. Authenticated: log_cds_interaction ───────────────────────────────────

  private buildLogCdsInteractionTool(): ModelContextTool {
    return {
      name: 'log_cds_interaction',
      description:
        'Appends a SHA-256 hash-chained, immutable HIPAA § 164.312(b) audit entry for any authenticated WebMCP clinical decision support call.',
      inputSchema: {
        type: 'object',
        properties: {
          tool_name: { type: 'string' },
          agent_origin: { type: 'string' },
          resource_refs: {
            type: 'array',
            items: { type: 'string' }
          },
          provider_disposition: {
            type: 'string',
            enum: ['accepted', 'modified', 'dismissed']
          }
        },
        required: ['tool_name', 'agent_origin', 'resource_refs', 'provider_disposition'],
        additionalProperties: false
      },
      outputSchema: {
        type: 'object',
        required: [
          'auditId',
          'auditHash',
          'previousHash',
          'timestampUtc',
          'encounterId',
          'providerDisposition',
          'hipaaSafeguard',
          'entryCount'
        ],
        properties: {
          auditId: { type: 'string' },
          auditHash: { type: 'string' },
          previousHash: { type: 'string' },
          timestampUtc: { type: 'string' },
          encounterId: { type: 'string' },
          providerDisposition: { type: 'string' },
          hipaaSafeguard: { type: 'string' },
          entryCount: { type: 'number' }
        }
      },
      execute: async (args) => {
        const activeId = this.getActiveEncounterId();
        if (!activeId) {
          return wrapTextResult(
            { error: 'No active authenticated encounter is open.', code: 'NO_ACTIVE_ENCOUNTER' },
            true
          );
        }
        const disposition = args['provider_disposition'] as ProviderDisposition;
        if (!['accepted', 'modified', 'dismissed'].includes(disposition)) {
          return wrapTextResult(
            { error: 'Invalid provider_disposition. Must be accepted, modified, or dismissed.', code: 'INVALID_DISPOSITION' },
            true
          );
        }

        const entry = this.appendCdsAuditEntry({
          encounterId: activeId,
          toolName: sanitizeText(args['tool_name'], 128),
          agentOrigin: sanitizeText(args['agent_origin'], 128),
          resourceRefs: Array.isArray(args['resource_refs'])
            ? args['resource_refs'].slice(0, 64).map(r => sanitizeText(String(r), 128))
            : [],
          providerDisposition: disposition
        });

        return wrapTextResult({
          auditId: entry.auditId,
          auditHash: entry.auditHash,
          previousHash: entry.previousHash,
          timestampUtc: entry.timestampUtc,
          encounterId: entry.encounterId,
          providerDisposition: entry.providerDisposition,
          hipaaSafeguard: entry.hipaaSafeguard,
          entryCount: this.cdsAuditLog().length
        });
      }
    };
  }
}
