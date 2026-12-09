// SPDX-License-Identifier: Apache-2.0
import { Injectable, signal, computed } from '@angular/core';

export type DataResidencyMode =
  | 'device-only'
  | 'community-enclave'
  | 'ephemeral-zero-persist';

export interface IOcapCareGovernanceState {
  /** Whether OCAP® & CARE sovereignty guardrails are actively enforced on exports */
  ocapEnforcementActive: boolean;
  /** Ownership: Community/Nation collective ownership metadata */
  communityStewardName: string;
  nationOrTerritory: string;
  collectiveOwnershipAcknowledged: boolean;
  /** Control: Affirmative community/patient opt-in required before any secondary use */
  blockSecondaryResearchByDefault: boolean;
  requireCommunityGovernanceSignoff: boolean;
  /** Access: Local-first patient/community access with 1-click revocation */
  localFirstSovereigntyEnforced: boolean;
  /** Possession: Physical and cryptographic custody posture */
  dataResidencyMode: DataResidencyMode;
  /** CARE: Collective Benefit, Authority to Control, Responsibility, Ethics */
  carePrinciplesBound: boolean;
}

export interface ICulturalSafetyChecklistItem {
  id: string;
  domain: 'relational' | 'anti-bias' | 'two-eyed-seeing' | 'community';
  title: string;
  guidance: string;
  checked: boolean;
}

export interface IFhirOcapConsentResource {
  resourceType: 'Consent';
  id: string;
  meta: {
    tag: Array<{ system: string; code: string; display: string }>;
  };
  status: 'active';
  scope: {
    coding: Array<{ system: string; code: string; display: string }>;
  };
  category: Array<{
    coding: Array<{ system: string; code: string; display: string }>;
  }>;
  dateTime: string;
  policyRule: {
    coding: Array<{ system: string; code: string; display: string }>;
  };
  provision: {
    type: 'deny' | 'permit';
    purpose: Array<{ system: string; code: string; display: string }>;
  };
  extension: Array<{
    url: string;
    valueString?: string;
    valueBoolean?: boolean;
  }>;
}

const DEFAULT_GOVERNANCE_STATE: IOcapCareGovernanceState = {
  ocapEnforcementActive: true,
  communityStewardName: 'Patient & Designated Community Steward',
  nationOrTerritory: 'Self-Identified by Patient (Never Assumed)',
  collectiveOwnershipAcknowledged: true,
  blockSecondaryResearchByDefault: true,
  requireCommunityGovernanceSignoff: true,
  localFirstSovereigntyEnforced: true,
  dataResidencyMode: 'device-only',
  carePrinciplesBound: true
};

const DEFAULT_CHECKLIST: ICulturalSafetyChecklistItem[] = [
  {
    id: 'relational-self-id',
    domain: 'relational',
    title: 'Invite Self-Identification Without Assumption',
    guidance:
      'Allow the patient to share Nation, community affiliation, language, and pronouns in their own words; never infer or pre-populate identity.',
    checked: false
  },
  {
    id: 'anti-bias-guardrail',
    domain: 'anti-bias',
    title: 'Guard Against Diagnostic Overshadowing & Race-Adjusted Bias',
    guidance:
      'Evaluate symptoms on physiological evidence without colonial stereotyping or race-adjusted clinical calculators (aligned with ACA §1557).',
    checked: false
  },
  {
    id: 'two-eyed-seeing',
    domain: 'two-eyed-seeing',
    title: 'Honor Two-Eyed Seeing (Etuaptmumk)',
    guidance:
      'Respect holistic wellness (physical, emotional, mental, spiritual, and land/community connection) alongside conventional biomedical care—never appropriating or substituting sacred traditions.',
    checked: false
  },
  {
    id: 'community-elder-support',
    domain: 'community',
    title: 'Offer Family, Advocate & Elder Coordination',
    guidance:
      'Support patient-requested involvement of family members, Indigenous patient navigators, or Elders/Knowledge Keepers in care-plan decisions.',
    checked: false
  }
];

@Injectable({
  providedIn: 'root'
})
export class IndigenousHealthSovereigntyService {
  /** Live OCAP® (Ownership, Control, Access, Possession) & CARE governance state */
  readonly governanceState = signal<IOcapCareGovernanceState>({
    ...DEFAULT_GOVERNANCE_STATE
  });

  /** Cultural Safety & Two-Eyed Seeing encounter checklist (blank by default per encounter) */
  readonly culturalSafetyChecklist = signal<ICulturalSafetyChecklistItem[]>(
    DEFAULT_CHECKLIST.map(item => ({ ...item }))
  );

  /** Computed OCAP® & CARE readiness percentage (0-100) */
  readonly ocapReadinessScore = computed<number>(() => {
    const g = this.governanceState();
    const pillars = [
      g.collectiveOwnershipAcknowledged,
      g.blockSecondaryResearchByDefault && g.requireCommunityGovernanceSignoff,
      g.localFirstSovereigntyEnforced,
      g.dataResidencyMode === 'device-only' ||
        g.dataResidencyMode === 'community-enclave' ||
        g.dataResidencyMode === 'ephemeral-zero-persist',
      g.carePrinciplesBound
    ];
    const satisfied = pillars.filter(Boolean).length;
    return Math.round((satisfied / pillars.length) * 100);
  });

  /** Computed Cultural Safety checklist completion summary */
  readonly checklistProgress = computed(() => {
    const items = this.culturalSafetyChecklist();
    const completed = items.filter(i => i.checked).length;
    return {
      completed,
      total: items.length,
      percent: items.length > 0 ? Math.round((completed / items.length) * 100) : 0
    };
  });

  /** Summary statuses for OCAP® pillars */
  readonly ocapPillarStatuses = computed(() => {
    const g = this.governanceState();
    return [
      {
        code: 'O',
        name: 'Ownership',
        status: g.collectiveOwnershipAcknowledged ? 'COLLECTIVE_BOUND' : 'UNBOUND',
        active: g.collectiveOwnershipAcknowledged,
        summary: 'Communities and patients retain collective and individual ownership of their health knowledge and records.'
      },
      {
        code: 'C',
        name: 'Control',
        status:
          g.blockSecondaryResearchByDefault && g.requireCommunityGovernanceSignoff
            ? 'CONSENT_GATED'
            : 'REVIEW_REQUIRED',
        active: g.blockSecondaryResearchByDefault && g.requireCommunityGovernanceSignoff,
        summary: 'Secondary research, AI training, and external sharing are blocked by default without affirmative governance sign-off.'
      },
      {
        code: 'A',
        name: 'Access',
        status: g.localFirstSovereigntyEnforced ? 'LOCAL_FIRST_OPEN' : 'RESTRICTED',
        active: g.localFirstSovereigntyEnforced,
        summary: 'Patients and designated stewards maintain direct, portable FHIR R4 access with 1-click revocation.'
      },
      {
        code: 'P',
        name: 'Possession',
        status:
          g.dataResidencyMode === 'device-only'
            ? 'DEVICE_CUSTODY'
            : g.dataResidencyMode === 'community-enclave'
              ? 'COMMUNITY_ENCLAVE'
              : 'EPHEMERAL_ZERO_PERSIST',
        active: true,
        summary: 'Physical and cryptographic custody remains on-device or in a designated sovereign enclave—zero server-side PHI persistence.'
      }
    ];
  });

  updateGovernance(patch: Partial<IOcapCareGovernanceState>): void {
    this.governanceState.update(curr => ({ ...curr, ...patch }));
  }

  toggleChecklistItem(id: string): void {
    this.culturalSafetyChecklist.update(items =>
      items.map(item => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  }

  resetChecklist(): void {
    this.culturalSafetyChecklist.set(DEFAULT_CHECKLIST.map(item => ({ ...item })));
  }

  /**
   * Builds HL7 FHIR R4 Meta tags encoding OCAP® and CARE Indigenous Data Sovereignty provenance.
   */
  buildFhirOcapMetaTags(): Array<{ system: string; code: string; display: string }> {
    const g = this.governanceState();
    const tags: Array<{ system: string; code: string; display: string }> = [
      {
        system: 'https://pocketgull.app/fhir/CodeSystem/indigenous-data-sovereignty',
        code: 'OCAP-ENFORCED',
        display: 'First Nations OCAP® Principles Enforced (Ownership, Control, Access, Possession)'
      },
      {
        system: 'https://pocketgull.app/fhir/CodeSystem/indigenous-data-sovereignty',
        code: `RESIDENCY-${g.dataResidencyMode.toUpperCase()}`,
        display: `Data Residency: ${g.dataResidencyMode}`
      }
    ];

    if (g.carePrinciplesBound) {
      tags.push({
        system: 'https://pocketgull.app/fhir/CodeSystem/indigenous-data-sovereignty',
        code: 'CARE-GIDA-BOUND',
        display: 'CARE Principles for Indigenous Data Governance Bound'
      });
    }

    if (g.blockSecondaryResearchByDefault) {
      tags.push({
        system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
        code: 'NOAUTH',
        display: 'Secondary research & AI model training prohibited without affirmative community consent'
      });
    }

    return tags;
  }

  /**
   * Serializes the active OCAP® / CARE governance posture into an HL7 FHIR R4 Consent resource
   * suitable for inclusion inside any exported FHIR R4 Document Bundle.
   */
  buildFhirOcapConsentResource(patientId = 'sovereign-patient'): IFhirOcapConsentResource {
    const g = this.governanceState();
    const safeId = patientId.replace(/[^a-zA-Z0-9-]/g, '-');

    return {
      resourceType: 'Consent',
      id: `consent-ocap-care-${safeId}`,
      meta: {
        tag: this.buildFhirOcapMetaTags()
      },
      status: 'active',
      scope: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/consentscope',
            code: 'patient-privacy',
            display: 'Privacy Consent & Indigenous Data Sovereignty'
          }
        ]
      },
      category: [
        {
          coding: [
            {
              system: 'https://pocketgull.app/fhir/CodeSystem/indigenous-data-sovereignty',
              code: 'OCAP-CARE-GOVERNANCE',
              display: 'Indigenous Data Sovereignty (OCAP® & CARE Principles)'
            }
          ]
        }
      ],
      dateTime: new Date().toISOString(),
      policyRule: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
            code: 'OPTIN',
            display: 'Affirmative Opt-In Required for Secondary Use'
          }
        ]
      },
      provision: {
        type: g.blockSecondaryResearchByDefault ? 'deny' : 'permit',
        purpose: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason',
            code: 'HRESCH',
            display: 'Healthcare Research (Denied by Default Under OCAP® Control)'
          }
        ]
      },
      extension: [
        {
          url: 'https://pocketgull.app/fhir/StructureDefinition/ocap-community-steward',
          valueString: g.communityStewardName
        },
        {
          url: 'https://pocketgull.app/fhir/StructureDefinition/ocap-nation-or-territory',
          valueString: g.nationOrTerritory
        },
        {
          url: 'https://pocketgull.app/fhir/StructureDefinition/ocap-data-residency',
          valueString: g.dataResidencyMode
        },
        {
          url: 'https://pocketgull.app/fhir/StructureDefinition/ocap-community-signoff-required',
          valueBoolean: g.requireCommunityGovernanceSignoff
        }
      ]
    };
  }
}
