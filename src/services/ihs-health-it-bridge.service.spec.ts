// SPDX-License-Identifier: Apache-2.0
import '@angular/compiler';
import { IhsHealthItBridgeService } from './ihs-health-it-bridge.service';
import { SmartOnFhirLaunchService } from './smart-on-fhir-launch.service';

describe('IhsHealthItBridgeService Unit Suite', () => {
  let service: IhsHealthItBridgeService;

  beforeEach(() => {
    service = new IhsHealthItBridgeService(new SmartOnFhirLaunchService());
  });

  it('1. Exposes Portland Area P.L. 93-638 and UIO adoption profiles by default', () => {
    const portlandProfiles = service.areaFilteredProfiles();
    expect(portlandProfiles.length).toBe(2);
    expect(portlandProfiles.some(p => p.pillar === 'TRIBAL_638')).toBe(true);
    expect(portlandProfiles.some(p => p.pillar === 'URBAN_UIO')).toBe(true);
    expect(portlandProfiles[0].tecPartnerExample).toContain('NPAIHB');
  });

  it('2. Maps all 6 core RPMS & Four Directions Warehouse modules to HL7 FHIR R4', () => {
    const crosswalk = service.rpmsCrosswalk();
    expect(crosswalk.length).toBe(6);
    const codes = crosswalk.map(item => item.rpmsModuleCode);
    expect(codes).toEqual([
      'CRS_SDPI',
      'BCMA_PHARM',
      'EDR_DENTAL',
      'PRC_REFERRAL',
      'PHR_PORTAL',
      'FOUR_DIRECTIONS_4DW'
    ]);
  });

  it('3. Builds PKCE SMART-on-FHIR launch URLs for PATH EHR, 638 Epic, and RPMS', () => {
    const pathLaunch = service.buildItuSmartLaunchUrl({
      ehrPlatform: 'PATH_EHR_ORACLE',
      launchToken: 'launch_path_ok'
    });
    expect(pathLaunch.vendor).toBe('IHS_PATH_EHR');
    expect(pathLaunch.authorizationUrl).toContain('ihs-path-ehr-sandbox');
    expect(pathLaunch.requestedScopes).toContain('patient/Observation.write');

    const tribal638Launch = service.buildItuSmartLaunchUrl({
      ehrPlatform: 'TRIBAL_INDEPENDENT_EPIC_OCHIN'
    });
    expect(tribal638Launch.vendor).toBe('EPIC');

    const rpmsLaunch = service.buildItuSmartLaunchUrl({
      ehrPlatform: 'RPMS_LEGACY_VISTA'
    });
    expect(rpmsLaunch.vendor).toBe('IHS_RPMS_FHIR');
  });

  it('4. Enqueues an offline CHR FHIR R4 Bundle with CARE/OCAP tags, SDPI HbA1c, and EDR periodontal cross-talk', () => {
    const bundle = service.enqueueOfflineChrEncounter({
      patientSafeHarborToken: 'CHR-Token-Portland-42',
      pillar: 'TRIBAL_638',
      ihsArea: 'PORTLAND',
      chiefComplaint: 'Home blood pressure & SDPI metabolic follow-up <script>alert(1)</script>',
      systolicBpMmHg: 134,
      diastolicBpMmHg: 84,
      sdpiHbA1cPercent: 9.2,
      maxPeriodontalPocketMm: 5,
      capturedAtIso: '2026-12-10T16:00:00.000Z'
    });

    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.type).toBe('collection');
    expect(service.queuedEncounterCount()).toBe(1);
    expect(bundle.meta.security.some(tag => tag.code === 'ZERO_CLOUD_EGRESS')).toBe(true);
    expect(bundle.meta.security.some(tag => tag.code === 'CARE_AUTHORITY_TO_CONTROL')).toBe(true);

    // Encounter + BP + SDPI HbA1c + EDR Periodontal = 4 entries
    expect(bundle.entry.length).toBe(4);
    const serialized = JSON.stringify(bundle);
    expect(serialized).not.toContain('<script>');
    expect(serialized).toContain('SDPI High-Priority Intensive Glycemic Outreach');
    expect(serialized).toContain('EDR/DHAT Oral-Systemic Alert');
  });

  it('5. Enforces HIPAA Safe Harbor §164.514 redaction on accidental SSN/MRN patterns and builds PRC ServiceRequest', () => {
    const prcRequest = service.buildPrcReferralServiceRequest({
      patientSafeHarborToken: 'Token-123-45-6789-Safe',
      originatingPillar: 'TRIBAL_638',
      ihsArea: 'PORTLAND',
      priority: 'PRIORITY_I_EMERGENT_LIFE_OR_LIMB',
      specialtyRequested: 'Retinal Ophthalmology <img src=x onerror=alert(1)>',
      clinicalReason: 'Proliferative diabetic retinopathy screening'
    });

    expect(prcRequest.resourceType).toBe('ServiceRequest');
    expect(prcRequest.priority).toBe('stat');
    expect(prcRequest.subject.display).toContain('[REDACTED-SAFE-HARBOR]');
    expect(prcRequest.subject.display).not.toContain('123-45-6789');
    expect(prcRequest.code.text).toBe('Retinal Ophthalmology');
    expect(prcRequest.meta.security[0].code).toBe('PRC_CLOSED_LOOP_CUSTODY');
  });
});
