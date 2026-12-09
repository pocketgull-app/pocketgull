// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect, beforeEach } from 'vitest';
import { IndigenousHealthSovereigntyService } from './indigenous-health-sovereignty.service';

describe('IndigenousHealthSovereigntyService', () => {
  let service: IndigenousHealthSovereigntyService;

  beforeEach(() => {
    service = new IndigenousHealthSovereigntyService();
  });

  it('reports 100% OCAP & CARE readiness by default and recalculates when flags change', () => {
    expect(service.ocapReadinessScore()).toBe(100);
    expect(service.ocapPillarStatuses()).toHaveLength(4);

    service.updateGovernance({ blockSecondaryResearchByDefault: false });
    expect(service.ocapReadinessScore()).toBe(80);
    const controlPillar = service.ocapPillarStatuses().find(p => p.code === 'C');
    expect(controlPillar?.status).toBe('REVIEW_REQUIRED');
  });

  it('starts Cultural Safety checklist blank per encounter and toggles/resets cleanly', () => {
    const initial = service.checklistProgress();
    expect(initial.total).toBe(4);
    expect(initial.completed).toBe(0);

    service.toggleChecklistItem('two-eyed-seeing');
    expect(service.checklistProgress().completed).toBe(1);
    expect(service.checklistProgress().percent).toBe(25);

    service.resetChecklist();
    expect(service.checklistProgress().completed).toBe(0);
  });

  it('generates a valid HL7 FHIR R4 Consent resource with OCAP & CARE provenance', () => {
    service.updateGovernance({
      communityStewardName: 'Designated Community Health Governance Circle',
      dataResidencyMode: 'community-enclave'
    });

    const consent = service.buildFhirOcapConsentResource('patient_001');
    expect(consent.resourceType).toBe('Consent');
    expect(consent.id).toBe('consent-ocap-care-patient-001');
    expect(consent.status).toBe('active');
    expect(consent.provision.type).toBe('deny');
    expect(consent.meta.tag.some(t => t.code === 'OCAP-ENFORCED')).toBe(true);
    expect(consent.meta.tag.some(t => t.code === 'CARE-GIDA-BOUND')).toBe(true);
    expect(consent.meta.tag.some(t => t.code === 'RESIDENCY-COMMUNITY-ENCLAVE')).toBe(true);
    expect(
      consent.extension.some(
        e => e.valueString === 'Designated Community Health Governance Circle'
      )
    ).toBe(true);
  });
});
