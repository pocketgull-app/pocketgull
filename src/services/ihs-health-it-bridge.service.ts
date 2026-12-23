// SPDX-License-Identifier: Apache-2.0
import { Injectable, signal, computed, inject } from '@angular/core';
import * as DOMPurify from 'dompurify';
import { getSecureRandomId } from '../utils/security-helper';
import { SmartOnFhirLaunchService, ISmartAuthUrlResult } from './smart-on-fhir-launch.service';

/**
 * Indian Health Service (IHS) Delivery Pillars (I / T / U)
 * - IHS_DIRECT: Federal Direct Service hospitals & health stations
 * - TRIBAL_638: P.L. 93-638 Title I Contract or Title V Self-Governance Compact facilities
 * - URBAN_UIO: Title V IHCIA Urban Indian Organizations (41 urban clinics nationwide)
 */
export type ItuDeliveryPillar = 'IHS_DIRECT' | 'TRIBAL_638' | 'URBAN_UIO';

/**
 * 12 Administrative Areas of the Indian Health Service
 */
export type IhsAdministrativeArea =
  | 'ALASKA'
  | 'ALBUQUERQUE'
  | 'BEMIDJI'
  | 'BILLINGS'
  | 'CALIFORNIA'
  | 'GREAT_PLAINS'
  | 'NASHVILLE'
  | 'NAVAJO'
  | 'OKLAHOMA_CITY'
  | 'PHOENIX'
  | 'PORTLAND'
  | 'TUCSON';

/**
 * Core Health IT stacks encountered across I/T/U facilities during the 2026-2030 transition.
 */
export type ItuEhrPlatform =
  | 'PATH_EHR_ORACLE'
  | 'RPMS_LEGACY_VISTA'
  | 'FOUR_DIRECTIONS_4DW'
  | 'TRIBAL_INDEPENDENT_EPIC_OCHIN';

export interface IIhsItuAdoptionProfile {
  id: string;
  pillar: ItuDeliveryPillar;
  ehrPlatform: ItuEhrPlatform;
  representativeRegion: IhsAdministrativeArea;
  title: string;
  governanceAuthority: string;
  tecPartnerExample: string;
  openSourceAdoptionPathway: string;
  offlinePriorityLevel: 'CRITICAL_FIELD_CHR' | 'HIGH_RURAL_CLINIC' | 'MODERATE_URBAN';
}

export interface IRpmsFhirCrosswalkItem {
  rpmsModuleCode: 'CRS_SDPI' | 'BCMA_PHARM' | 'EDR_DENTAL' | 'PRC_REFERRAL' | 'PHR_PORTAL' | 'FOUR_DIRECTIONS_4DW';
  rpmsPackageName: string;
  fhirR4Resources: string[];
  terminologySystems: string[];
  pocketGullSidecarRole: string;
}

export interface IOfflineChrEncounterInput {
  /** Safe Harbor §164.514 de-identified token (e.g., "CHR-Token-402", never MRN/SSN/name) */
  patientSafeHarborToken: string;
  pillar: ItuDeliveryPillar;
  ihsArea: IhsAdministrativeArea;
  chiefComplaint: string;
  systolicBpMmHg: number;
  diastolicBpMmHg: number;
  /** Special Diabetes Program for Indians (SDPI) point-of-care HbA1c (%) */
  sdpiHbA1cPercent?: number;
  /** Dental Health Aide Therapist (DHAT) / EDR max periodontal pocket depth (mm) */
  maxPeriodontalPocketMm?: number;
  capturedAtIso?: string;
}

export interface IFhirCoding {
  system: string;
  code: string;
  display: string;
}

export interface IIhsFhirBundleEntry {
  fullUrl: string;
  resource: Record<string, unknown>;
}

export interface IIhsSovereignFhirBundle {
  resourceType: 'Bundle';
  id: string;
  type: 'collection';
  timestamp: string;
  meta: {
    profile: string[];
    security: IFhirCoding[];
  };
  entry: IIhsFhirBundleEntry[];
}

export type PrcMedicalPriority =
  | 'PRIORITY_I_EMERGENT_LIFE_OR_LIMB'
  | 'PRIORITY_II_PREVENTIVE_AND_ACUTE'
  | 'PRIORITY_III_PRIMARY_AND_SPECIALTY'
  | 'PRIORITY_IV_CHRONIC_REHABILITATIVE';

export interface IPrcReferralInput {
  patientSafeHarborToken: string;
  originatingPillar: ItuDeliveryPillar;
  ihsArea: IhsAdministrativeArea;
  priority: PrcMedicalPriority;
  specialtyRequested: string;
  clinicalReason: string;
  authoredOnIso?: string;
}

export interface IPrcFhirServiceRequest {
  resourceType: 'ServiceRequest';
  id: string;
  status: 'active';
  intent: 'order';
  priority: 'stat' | 'urgent' | 'asap' | 'routine';
  meta: {
    security: IFhirCoding[];
  };
  category: Array<{ coding: IFhirCoding[]; text: string }>;
  code: { text: string };
  subject: { display: string };
  authoredOn: string;
  note: Array<{ text: string }>;
}

const ITU_ADOPTION_PROFILES: IIhsItuAdoptionProfile[] = [
  {
    id: 'portland_638_compact',
    pillar: 'TRIBAL_638',
    ehrPlatform: 'TRIBAL_INDEPENDENT_EPIC_OCHIN',
    representativeRegion: 'PORTLAND',
    title: 'Portland Area P.L. 93-638 Tribal Self-Governance Clinics (OR / WA / ID)',
    governanceAuthority: 'Sovereign Tribal Council & Tribal Health Authority (Title I / Title V Compact)',
    tecPartnerExample: 'Northwest Portland Area Indian Health Board (NPAIHB — serving 43 federally recognized tribes)',
    openSourceAdoptionPathway:
      'Direct Tribal Health Director / Tribal IRB authorization via SMART-on-FHIR PKCE launch (Epic / OCHIN or RPMS) under perpetual zero-cost 638 license; bypasses multi-year federal ATO bottleneck while keeping 100% data custody local.',
    offlinePriorityLevel: 'CRITICAL_FIELD_CHR'
  },
  {
    id: 'oklahoma_path_ehr_pilot',
    pillar: 'IHS_DIRECT',
    ehrPlatform: 'PATH_EHR_ORACLE',
    representativeRegion: 'OKLAHOMA_CITY',
    title: 'PATH EHR Enterprise Modernized Service Units (Lawton Pilot & Cohort Sites)',
    governanceAuthority: 'IHS Office of Information Technology (OIT) & Enterprise Collaboration Group (ECG)',
    tecPartnerExample: 'Southern Plains Tribal Health Board (SPTHB)',
    openSourceAdoptionPathway:
      'Client-side SMART-on-FHIR USCDI v3 companion app registered against Oracle Health / Cerner Millennium R4 endpoints plus offline CHR store-and-forward bundle export during WAN outages.',
    offlinePriorityLevel: 'HIGH_RURAL_CLINIC'
  },
  {
    id: 'legacy_rpms_4dw_bridge',
    pillar: 'IHS_DIRECT',
    ehrPlatform: 'RPMS_LEGACY_VISTA',
    representativeRegion: 'NAVAJO',
    title: 'RPMS & Four Directions Warehouse (4DW) Transition Sites',
    governanceAuthority: 'IHS Area Office / Local Service Unit Clinical Applications Coordinator (CAC)',
    tecPartnerExample: 'Navajo Epidemiology Center (NEC)',
    openSourceAdoptionPathway:
      'Zero-install browser/PWA C-CDA 2.1 & FHIR R4 Bundle translator bridging decentralized RPMS CRS/EDR/BCMA summaries with the Four Directions Warehouse archive.',
    offlinePriorityLevel: 'CRITICAL_FIELD_CHR'
  },
  {
    id: 'portland_urban_uio',
    pillar: 'URBAN_UIO',
    ehrPlatform: 'TRIBAL_INDEPENDENT_EPIC_OCHIN',
    representativeRegion: 'PORTLAND',
    title: 'Title V Urban Indian Organizations (e.g., NARA NW — Portland, OR)',
    governanceAuthority: 'Independent 501(c)(3) Urban Indian Board of Directors (IHCIA Title V)',
    tecPartnerExample: 'Urban Indian Health Institute (UIHI) & NPAIHB',
    openSourceAdoptionPathway:
      'Rapid pilot deployment as a patient-held Personal Health Record (PHR) & PRC specialty referral wallet so urban Native patients keep longitudinal continuity across tribal and city hospitals.',
    offlinePriorityLevel: 'MODERATE_URBAN'
  }
];

const RPMS_FHIR_CROSSWALK: IRpmsFhirCrosswalkItem[] = [
  {
    rpmsModuleCode: 'CRS_SDPI',
    rpmsPackageName: 'Clinical Reporting System (CRS) & Special Diabetes Program for Indians (SDPI)',
    fhirR4Resources: ['Observation', 'Condition', 'CarePlan'],
    terminologySystems: ['http://loinc.org', 'http://snomed.info/sct'],
    pocketGullSidecarRole: 'Offline CHR glycemic/BP tracking and 3-Act metabolic resilience care plan synthesis.'
  },
  {
    rpmsModuleCode: 'BCMA_PHARM',
    rpmsPackageName: 'Bar Code Medication Administration (BCMA) & RPMS Outpatient Pharmacy',
    fhirR4Resources: ['MedicationRequest', 'MedicationAdministration', 'DetectedIssue'],
    terminologySystems: ['http://www.nlm.nih.gov/research/umls/rxnorm'],
    pocketGullSidecarRole: 'ISMP Tall-Man LASA linting (@pocketgull/ismp-clinical-guard) and Indigenous botanical CYP450 interaction checks.'
  },
  {
    rpmsModuleCode: 'EDR_DENTAL',
    rpmsPackageName: 'RPMS Electronic Dental Record (EDR) & DHAT Field Charting',
    fhirR4Resources: ['ClinicalImpression', 'Observation', 'BodyStructure'],
    terminologySystems: ['http://snomed.info/sct', 'http://terminology.hl7.org/CodeSystem/ex-tooth'],
    pocketGullSidecarRole: 'FDI 32-tooth odontogram and Systemic Inflammatory Burden Index (SIBI) periodontal-to-HbA1c cross-talk.'
  },
  {
    rpmsModuleCode: 'PRC_REFERRAL',
    rpmsPackageName: 'Purchased/Referred Care (PRC, formerly Contract Health Services / CHS)',
    fhirR4Resources: ['ServiceRequest', 'Task', 'DocumentReference'],
    terminologySystems: ['http://snomed.info/sct', 'http://loinc.org'],
    pocketGullSidecarRole: 'Closed-loop PRC Priority I-IV referral packet ensuring external hospital visit summaries return to the clinic.'
  },
  {
    rpmsModuleCode: 'PHR_PORTAL',
    rpmsPackageName: 'IHS Personal Health Record (PHR)',
    fhirR4Resources: ['Bundle', 'Patient', 'Immunization', 'AllergyIntolerance'],
    terminologySystems: ['http://hl7.org/fhir/sid/cvx', 'http://loinc.org'],
    pocketGullSidecarRole: 'Zero-egress patient-held PHR wallet rendered in multi-script PocketGull v4.0 typography (UCAS / syllabics support).'
  },
  {
    rpmsModuleCode: 'FOUR_DIRECTIONS_4DW',
    rpmsPackageName: 'Four Directions Warehouse (4DW) Legacy RPMS Archive',
    fhirR4Resources: ['DocumentReference', 'Composition', 'Bundle'],
    terminologySystems: ['http://loinc.org', 'urn:oid:2.16.840.1.113883.10.20.22.1.2'],
    pocketGullSidecarRole: 'Longitudinal C-CDA / FHIR R4 normalization preserving historical RPMS clinical context during PATH EHR cutover.'
  }
];

@Injectable({
  providedIn: 'root'
})
export class IhsHealthItBridgeService {
  private readonly smartLaunch: SmartOnFhirLaunchService;

  readonly adoptionProfiles = signal<IIhsItuAdoptionProfile[]>(ITU_ADOPTION_PROFILES);
  readonly rpmsCrosswalk = signal<IRpmsFhirCrosswalkItem[]>(RPMS_FHIR_CROSSWALK);
  readonly selectedArea = signal<IhsAdministrativeArea>('PORTLAND');
  readonly offlineChrQueue = signal<IIhsSovereignFhirBundle[]>([]);

  readonly areaFilteredProfiles = computed(() => {
    const area = this.selectedArea();
    return this.adoptionProfiles().filter(p => p.representativeRegion === area);
  });

  readonly queuedEncounterCount = computed(() => this.offlineChrQueue().length);

  constructor(customSmartLaunch?: SmartOnFhirLaunchService) {
    if (customSmartLaunch) {
      this.smartLaunch = customSmartLaunch;
    } else {
      try {
        this.smartLaunch = inject(SmartOnFhirLaunchService, { optional: true }) ?? new SmartOnFhirLaunchService();
      } catch {
        this.smartLaunch = new SmartOnFhirLaunchService();
      }
    }
  }

  /**
   * SSR-safe DOMPurify string sanitizer enforcing HIPAA §164.514 & OWASP XSS neutrality.
   */
  public sanitizeClinicalText(input: string): string {
    if (!input) return '';
    try {
      const purifyObj = DOMPurify as unknown as {
        default?: { sanitize?: (s: string, opts?: unknown) => string };
        sanitize?: (s: string, opts?: unknown) => string;
      };
      const purifyFn = purifyObj.default?.sanitize || purifyObj.sanitize;
      if (typeof purifyFn === 'function') {
        const cleaned = purifyFn(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
        if (typeof cleaned === 'string' && !cleaned.includes('<') && !cleaned.includes('onerror=')) {
          return cleaned.trim();
        }
      }
    } catch {
      // Fall through to deterministic tag stripping in headless SSR/Node
    }
    let result = input;
    let prev = '';
    while (result !== prev) {
      prev = result;
      result = result.replace(/<[^>]*>?/gm, '');
    }
    return result.replace(/["']/g, '').trim();
  }

  /**
   * Strips accidental direct identifiers (SSN or 9+ digit MRN patterns) to enforce HIPAA Safe Harbor §164.514.
   */
  public enforceSafeHarborToken(rawToken: string): string {
    const sanitized = this.sanitizeClinicalText(rawToken);
    const redacted = sanitized
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED-SAFE-HARBOR]')
      .replace(/\b\d{9,}\b/g, '[REDACTED-SAFE-HARBOR]');
    return redacted || `CHR-SAFE-TOKEN-${getSecureRandomId()}`;
  }

  /**
   * Builds a PKCE SMART-on-FHIR authorization URL tailored to an I/T/U EHR stack
   * (PATH EHR on Oracle Health, RPMS FHIR facade, or 638 Tribal Epic/OCHIN).
   */
  public buildItuSmartLaunchUrl(params: {
    ehrPlatform: ItuEhrPlatform;
    fhirBaseUrl?: string;
    clientId?: string;
    launchToken?: string;
  }): ISmartAuthUrlResult {
    const vendor =
      params.ehrPlatform === 'PATH_EHR_ORACLE'
        ? 'IHS_PATH_EHR'
        : params.ehrPlatform === 'TRIBAL_INDEPENDENT_EPIC_OCHIN'
          ? 'EPIC'
          : 'IHS_RPMS_FHIR';

    return this.smartLaunch.buildAuthorizationUrl({
      vendor,
      fhirBaseUrl: params.fhirBaseUrl || '',
      clientId: params.clientId || 'pocketgull-itu-sovereign-sidecar',
      redirectUri: 'https://pocketgull.app/launch/callback',
      scope: 'launch/patient patient/Patient.read patient/Observation.read patient/Observation.write patient/ServiceRequest.read openid fhirUser',
      launchToken: params.launchToken
    });
  }

  /**
   * Builds a CARE/OCAP-tagged HL7 FHIR R4 Bundle for an offline Community Health Representative (CHR)
   * field encounter and appends it to the local store-and-forward queue (zero cloud egress).
   */
  public enqueueOfflineChrEncounter(input: IOfflineChrEncounterInput): IIhsSovereignFhirBundle {
    const bundleId = `ihs-chr-bundle-${getSecureRandomId()}`;
    const encounterId = `chr-enc-${getSecureRandomId()}`;
    const bpObsId = `chr-bp-${getSecureRandomId()}`;
    const timestamp = input.capturedAtIso || new Date().toISOString();
    const safeToken = this.enforceSafeHarborToken(input.patientSafeHarborToken);
    const cleanComplaint = this.sanitizeClinicalText(input.chiefComplaint);

    const sovereigntySecurityTags: IFhirCoding[] = [
      {
        system: 'https://pocketgull.app/fhir/CodeSystem/indigenous-data-sovereignty',
        code: 'CARE_AUTHORITY_TO_CONTROL',
        display: 'CARE Principles & OCAP Sovereign Tribal/Patient Custody'
      },
      {
        system: 'https://pocketgull.app/fhir/CodeSystem/egress-posture',
        code: 'ZERO_CLOUD_EGRESS',
        display: 'Local-First Offline Store-and-Forward (HIPAA Safe Harbor 164.514)'
      }
    ];

    const entries: IIhsFhirBundleEntry[] = [
      {
        fullUrl: `urn:uuid:${encounterId}`,
        resource: {
          resourceType: 'Encounter',
          id: encounterId,
          status: 'finished',
          class: {
            system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
            code: 'HH',
            display: 'home health (CHR Field Visit)'
          },
          serviceType: {
            text: `${input.pillar} (${input.ihsArea} Area) — Community Health Representative Visit`
          },
          subject: {
            display: safeToken
          },
          period: {
            start: timestamp,
            end: timestamp
          },
          reasonCode: [{ text: cleanComplaint }]
        }
      },
      {
        fullUrl: `urn:uuid:${bpObsId}`,
        resource: {
          resourceType: 'Observation',
          id: bpObsId,
          status: 'final',
          category: [
            {
              coding: [
                {
                  system: 'http://terminology.hl7.org/CodeSystem/observation-category',
                  code: 'vital-signs',
                  display: 'Vital Signs'
                }
              ]
            }
          ],
          code: {
            coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel with all children optional' }],
            text: 'Blood Pressure Panel'
          },
          subject: { display: safeToken },
          encounter: { reference: `urn:uuid:${encounterId}` },
          effectiveDateTime: timestamp,
          component: [
            {
              code: { coding: [{ system: 'http://loinc.org', code: '8480-6', display: 'Systolic blood pressure' }] },
              valueQuantity: { value: input.systolicBpMmHg, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' }
            },
            {
              code: { coding: [{ system: 'http://loinc.org', code: '8462-4', display: 'Diastolic blood pressure' }] },
              valueQuantity: { value: input.diastolicBpMmHg, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' }
            }
          ]
        }
      }
    ];

    if (typeof input.sdpiHbA1cPercent === 'number' && Number.isFinite(input.sdpiHbA1cPercent)) {
      const a1cId = `chr-sdpi-a1c-${getSecureRandomId()}`;
      const sdpiStratum =
        input.sdpiHbA1cPercent >= 9.0
          ? 'SDPI High-Priority Intensive Glycemic Outreach (HbA1c >= 9.0%)'
          : input.sdpiHbA1cPercent >= 7.0
            ? 'SDPI Stepped Metabolic Coaching Target (7.0% - 8.9%)'
            : 'SDPI Glycemic Stability (< 7.0%)';

      entries.push({
        fullUrl: `urn:uuid:${a1cId}`,
        resource: {
          resourceType: 'Observation',
          id: a1cId,
          status: 'final',
          code: {
            coding: [{ system: 'http://loinc.org', code: '4548-4', display: 'Hemoglobin A1c/Hemoglobin.total in Blood' }],
            text: 'SDPI Point-of-Care HbA1c'
          },
          subject: { display: safeToken },
          encounter: { reference: `urn:uuid:${encounterId}` },
          effectiveDateTime: timestamp,
          valueQuantity: { value: input.sdpiHbA1cPercent, unit: '%', system: 'http://unitsofmeasure.org', code: '%' },
          note: [{ text: `${sdpiStratum} [Evidence Tier: Level A — IHS SDPI Outcomes]` }]
        }
      });
    }

    if (typeof input.maxPeriodontalPocketMm === 'number' && Number.isFinite(input.maxPeriodontalPocketMm)) {
      const edrId = `chr-edr-perio-${getSecureRandomId()}`;
      const oralSystemicFlag =
        input.maxPeriodontalPocketMm >= 4
          ? 'EDR/DHAT Oral-Systemic Alert: PPD >= 4mm elevates Systemic Inflammatory Burden Index (coordinate dental + SDPI care)'
          : 'EDR/DHAT Periodontal Screening Within Baseline (< 4mm)';

      entries.push({
        fullUrl: `urn:uuid:${edrId}`,
        resource: {
          resourceType: 'Observation',
          id: edrId,
          status: 'final',
          code: {
            coding: [{ system: 'http://snomed.info/sct', code: '251283005', display: 'Periodontal pocket depth' }],
            text: 'DHAT / EDR Max Periodontal Probing Depth'
          },
          subject: { display: safeToken },
          encounter: { reference: `urn:uuid:${encounterId}` },
          effectiveDateTime: timestamp,
          valueQuantity: { value: input.maxPeriodontalPocketMm, unit: 'mm', system: 'http://unitsofmeasure.org', code: 'mm' },
          note: [{ text: oralSystemicFlag }]
        }
      });
    }

    const bundle: IIhsSovereignFhirBundle = {
      resourceType: 'Bundle',
      id: bundleId,
      type: 'collection',
      timestamp,
      meta: {
        profile: ['http://hl7.org/fhir/us/core/StructureDefinition/us-core-documentreference'],
        security: sovereigntySecurityTags
      },
      entry: entries
    };

    this.offlineChrQueue.update(queue => [...queue, bundle]);
    return bundle;
  }

  /**
   * Builds an HL7 FHIR R4 ServiceRequest for Purchased/Referred Care (PRC) external specialty referrals
   * so records return cleanly across the I/T/U <-> outside regional hospital boundary.
   */
  public buildPrcReferralServiceRequest(input: IPrcReferralInput): IPrcFhirServiceRequest {
    const reqId = `ihs-prc-${getSecureRandomId()}`;
    const safeToken = this.enforceSafeHarborToken(input.patientSafeHarborToken);
    const cleanSpecialty = this.sanitizeClinicalText(input.specialtyRequested);
    const cleanReason = this.sanitizeClinicalText(input.clinicalReason);
    const authoredOn = input.authoredOnIso || new Date().toISOString();

    const fhirPriorityMap: Record<PrcMedicalPriority, 'stat' | 'urgent' | 'asap' | 'routine'> = {
      PRIORITY_I_EMERGENT_LIFE_OR_LIMB: 'stat',
      PRIORITY_II_PREVENTIVE_AND_ACUTE: 'urgent',
      PRIORITY_III_PRIMARY_AND_SPECIALTY: 'asap',
      PRIORITY_IV_CHRONIC_REHABILITATIVE: 'routine'
    };

    return {
      resourceType: 'ServiceRequest',
      id: reqId,
      status: 'active',
      intent: 'order',
      priority: fhirPriorityMap[input.priority],
      meta: {
        security: [
          {
            system: 'https://pocketgull.app/fhir/CodeSystem/indigenous-data-sovereignty',
            code: 'PRC_CLOSED_LOOP_CUSTODY',
            display: 'IHS / 638 Purchased/Referred Care — Return Discharge C-CDA/FHIR Summary to Originating I/T/U Clinic & Patient PHR'
          }
        ]
      },
      category: [
        {
          coding: [
            {
              system: 'http://snomed.info/sct',
              code: '3457005',
              display: 'Patient referral'
            }
          ],
          text: `IHS Purchased/Referred Care (${input.priority}) — ${input.originatingPillar} (${input.ihsArea} Area)`
        }
      ],
      code: {
        text: cleanSpecialty
      },
      subject: {
        display: safeToken
      },
      authoredOn,
      note: [
        {
          text: `Clinical Indication: ${cleanReason}. Closed-Loop PRC Covenant: Return structured FHIR R4 / C-CDA consult summary to patient-held PHR and originating ${input.originatingPillar} facility.`
        }
      ]
    };
  }
}
