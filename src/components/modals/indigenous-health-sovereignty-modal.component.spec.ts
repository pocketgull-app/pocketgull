// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect, beforeEach } from 'vitest';
import { Injector, runInInjectionContext } from '@angular/core';
import { IndigenousHealthSovereigntyModalComponent } from './indigenous-health-sovereignty-modal.component';
import { IndigenousHealthSovereigntyService } from '../../services/indigenous-health-sovereignty.service';

describe('IndigenousHealthSovereigntyModalComponent', () => {
  let component: IndigenousHealthSovereigntyModalComponent;
  let service: IndigenousHealthSovereigntyService;

  beforeEach(() => {
    const injector = Injector.create({
      providers: [
        IndigenousHealthSovereigntyModalComponent,
        IndigenousHealthSovereigntyService
      ]
    });
    service = injector.get(IndigenousHealthSovereigntyService);
    component = runInInjectionContext(injector, () =>
      injector.get(IndigenousHealthSovereigntyModalComponent)
    );
  });

  it('defaults to the OCAP & CARE tab and serializes FHIR Consent JSON', () => {
    expect(component.activeTab()).toBe('ocap');
    const parsed = JSON.parse(component.fhirConsentJson());
    expect(parsed.resourceType).toBe('Consent');
    expect(parsed.status).toBe('active');
  });

  it('updates data residency mode and toggles governance flags via service', () => {
    component.setResidencyMode('ephemeral-zero-persist');
    expect(service.governanceState().dataResidencyMode).toBe('ephemeral-zero-persist');

    component.toggleGovernanceFlag('blockSecondaryResearchByDefault');
    expect(service.governanceState().blockSecondaryResearchByDefault).toBe(false);
  });

  it('sets copy feedback when copying FHIR R4 Consent JSON', () => {
    component.copyFhirConsent();
    expect(component.copyFeedback()).toContain('Copied');
  });
});
