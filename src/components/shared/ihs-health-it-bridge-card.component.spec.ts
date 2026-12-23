// SPDX-License-Identifier: Apache-2.0
import '@angular/compiler';
import { IhsHealthItBridgeCardComponent } from './ihs-health-it-bridge-card.component';
import { IhsHealthItBridgeService } from '../../services/ihs-health-it-bridge.service';
import { SmartOnFhirLaunchService } from '../../services/smart-on-fhir-launch.service';

describe('IhsHealthItBridgeCardComponent Suite', () => {
  let component: IhsHealthItBridgeCardComponent;
  let bridgeService: IhsHealthItBridgeService;

  beforeEach(() => {
    bridgeService = new IhsHealthItBridgeService(new SmartOnFhirLaunchService());
    component = new IhsHealthItBridgeCardComponent(bridgeService);
  });

  it('1. Initializes on topology tab filtered to Portland Area (638 & UIO) profiles', () => {
    expect(component.activeTab()).toBe('topology');
    expect(component.areaFilter()).toBe('PORTLAND');
    expect(component.visibleProfiles().length).toBe(2);
    expect(component.rpmsCrosswalk().length).toBe(6);
  });

  it('2. Filters I/T/U profiles across Oklahoma PATH EHR Pilot, Navajo RPMS/4DW, and All', () => {
    component.setAreaFilter('OKLAHOMA_CITY');
    expect(component.visibleProfiles().length).toBe(1);
    expect(component.visibleProfiles()[0].ehrPlatform).toBe('PATH_EHR_ORACLE');

    component.setAreaFilter('NAVAJO');
    expect(component.visibleProfiles().length).toBe(1);
    expect(component.visibleProfiles()[0].ehrPlatform).toBe('RPMS_LEGACY_VISTA');

    component.setAreaFilter('ALL');
    expect(component.visibleProfiles().length).toBe(4);
  });

  it('3. Previews SMART-on-FHIR PKCE authorization URLs for PATH EHR and 638 Epic', () => {
    component.previewSmartLaunch('PATH_EHR_ORACLE');
    const preview = component.smartLaunchPreview();
    expect(preview).not.toBeNull();
    expect(preview?.vendor).toBe('IHS_PATH_EHR');
    expect(preview?.authorizationUrl).toContain('ihs-path-ehr-sandbox');
  });

  it('4. Enqueues an Offline CHR FHIR R4 Bundle and increments the queue counter', () => {
    component.activeTab.set('chr_offline');
    expect(component.queuedCount()).toBe(0);

    const bundle = component.generateOfflineChrBundle();
    expect(component.queuedCount()).toBe(1);
    expect(bundle.entry.length).toBe(4);
    expect(component.latestChrBundleJson()).toContain('ZERO_CLOUD_EGRESS');
  });

  it('5. Generates a closed-loop PRC Priority ServiceRequest across Filter Tabs', () => {
    component.activeTab.set('prc_referral');
    component.prcPriority.set('PRIORITY_I_EMERGENT_LIFE_OR_LIMB');
    const prc = component.generatePrcReferral();

    expect(prc.resourceType).toBe('ServiceRequest');
    expect(prc.priority).toBe('stat');
    expect(component.latestPrcRequestJson()).toContain('PRC_CLOSED_LOOP_CUSTODY');
  });
});
