// SPDX-License-Identifier: Apache-2.0
import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IhsHealthItBridgeService,
  IhsAdministrativeArea,
  ItuDeliveryPillar,
  ItuEhrPlatform,
  IIhsSovereignFhirBundle,
  IPrcFhirServiceRequest,
  PrcMedicalPriority
} from '../../services/ihs-health-it-bridge.service';
import { ISmartAuthUrlResult } from '../../services/smart-on-fhir-launch.service';

export type IhsBridgeCardTab = 'topology' | 'chr_offline' | 'prc_referral';
export type AreaFilterChoice = 'ALL' | 'PORTLAND' | 'OKLAHOMA_CITY' | 'NAVAJO';

@Component({
  selector: 'app-ihs-health-it-bridge-card',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rounded-2xl bg-zinc-950 border border-emerald-500/30 p-5 shadow-2xl space-y-4 font-pocketgull-inter text-zinc-100">

      <!-- Header Banner -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center text-xl">
            🧭
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-sm font-bold font-pocketgull-mono text-emerald-300">
                IHS / 638 / UIO Health IT Interoperability Bridge
              </h3>
              <span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-emerald-950 text-emerald-300 border border-emerald-500/30 font-pocketgull-mono">
                PATH EHR &bull; RPMS &bull; 4DW
              </span>
            </div>
            <p class="text-xs text-zinc-300">
              SMART-on-FHIR R4 Sidecar, Offline CHR Store-and-Forward Field Kit &amp; Closed-Loop PRC Continuity
            </p>
          </div>
        </div>

        <!-- Offline Queue Counter Status Tag -->
        <div class="px-3 py-1.5 rounded-lg bg-zinc-900 border border-emerald-500/40 text-xs font-mono tabular-nums text-emerald-300">
          <span class="text-zinc-400">Offline CHR Queue:</span>
          <strong class="ml-1 text-emerald-200">{{ queuedCount() }}</strong>
          <span class="ml-1 text-[10px] text-zinc-400">Bundles</span>
        </div>
      </div>

      <!-- Primary Navigation Filter Tabs (44px+ Touch Targets) -->
      <div role="tablist" aria-label="IHS Health IT Bridge Sections" class="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'topology'"
          (click)="activeTab.set('topology')"
          [class]="activeTab() === 'topology'
            ? 'min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-800 text-emerald-50 border border-emerald-400/40 shadow-sm'
            : 'min-h-[44px] px-4 py-2 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-900/70 border border-zinc-800 hover:text-zinc-100 hover:bg-zinc-900'"
        >
          🏛️ I / T / U &amp; RPMS Crosswalk
        </button>
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'chr_offline'"
          (click)="activeTab.set('chr_offline')"
          [class]="activeTab() === 'chr_offline'
            ? 'min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-800 text-emerald-50 border border-emerald-400/40 shadow-sm'
            : 'min-h-[44px] px-4 py-2 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-900/70 border border-zinc-800 hover:text-zinc-100 hover:bg-zinc-900'"
        >
          📡 Offline CHR Field Kit (SDPI + EDR)
        </button>
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeTab() === 'prc_referral'"
          (click)="activeTab.set('prc_referral')"
          [class]="activeTab() === 'prc_referral'
            ? 'min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-800 text-emerald-50 border border-emerald-400/40 shadow-sm'
            : 'min-h-[44px] px-4 py-2 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-900/70 border border-zinc-800 hover:text-zinc-100 hover:bg-zinc-900'"
        >
          🔄 Purchased/Referred Care (PRC)
        </button>
      </div>

      <!-- TAB 1: I / T / U Topology, SMART Launch & RPMS-to-FHIR Crosswalk -->
      @if (activeTab() === 'topology') {
        <div class="space-y-4">
          <!-- Regional Filter Bar -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold text-zinc-300">Filter by IHS Administrative Area:</span>
            <div class="flex flex-wrap gap-2">
              @for (area of areaFilterOptions; track area.code) {
                <button
                  type="button"
                  (click)="setAreaFilter(area.code)"
                  [class]="areaFilter() === area.code
                    ? 'min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-emerald-900/80 text-emerald-200 border border-emerald-400/50'
                    : 'min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-mono text-zinc-300 bg-zinc-900 border border-zinc-800 hover:border-zinc-700'"
                >
                  {{ area.label }}
                </button>
              }
            </div>
          </div>

          <!-- I / T / U Adoption Profile Cards -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            @for (profile of visibleProfiles(); track profile.id) {
              <div class="p-4 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2.5 flex flex-col justify-between">
                <div class="space-y-2">
                  <div class="flex items-start justify-between gap-2">
                    <h4 class="font-bold text-zinc-100 text-xs leading-snug">{{ profile.title }}</h4>
                    <span class="px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-950 text-emerald-300 border border-emerald-500/30 font-mono shrink-0">
                      {{ profile.pillar }}
                    </span>
                  </div>
                  <div class="text-[11px] text-zinc-300">
                    <strong class="text-zinc-200">Governance:</strong> {{ profile.governanceAuthority }}
                  </div>
                  <div class="text-[11px] text-zinc-300">
                    <strong class="text-emerald-300">TEC Partner:</strong> {{ profile.tecPartnerExample }}
                  </div>
                  <p class="text-[11px] text-zinc-300 leading-relaxed">
                    {{ profile.openSourceAdoptionPathway }}
                  </p>
                </div>

                <div class="pt-2 border-t border-zinc-800 flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono text-zinc-400">
                    Stack: <strong class="text-zinc-200">{{ profile.ehrPlatform }}</strong>
                  </span>
                  <button
                    type="button"
                    (click)="previewSmartLaunch(profile.ehrPlatform)"
                    class="min-h-[44px] px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-emerald-950 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-semibold"
                  >
                    Preview SMART PKCE
                  </button>
                </div>
              </div>
            }
          </div>

          <!-- SMART-on-FHIR PKCE Preview Drawer -->
          @if (smartLaunchPreview(); as launch) {
            <div class="p-3.5 rounded-xl bg-zinc-900 border border-emerald-500/40 space-y-1.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="font-bold font-mono text-emerald-300">
                  SMART-on-FHIR R4 PKCE Authorization Preview ({{ launch.vendor }})
                </span>
                <span class="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-200 text-[10px] font-mono">
                  S256 PKCE
                </span>
              </div>
              <div class="text-[11px] font-mono text-zinc-300 break-all bg-zinc-950 p-2.5 rounded-lg border border-zinc-800">
                {{ launch.authorizationUrl }}
              </div>
              <div class="text-[10px] font-mono text-zinc-400">
                Scopes: <span class="text-zinc-200">{{ launch.requestedScopes }}</span>
              </div>
            </div>
          }

          <!-- RPMS & Four Directions Warehouse (4DW) Crosswalk -->
          <div class="space-y-2 pt-2">
            <h4 class="text-xs font-bold font-mono uppercase text-emerald-300">
              RPMS &amp; Four Directions Warehouse (4DW) &rarr; HL7 FHIR R4 Crosswalk
            </h4>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              @for (item of rpmsCrosswalk(); track item.rpmsModuleCode) {
                <div class="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-zinc-100 text-[11px]">{{ item.rpmsPackageName }}</span>
                    <span class="px-1.5 py-0.5 rounded bg-zinc-950 text-emerald-300 border border-zinc-700 text-[10px] font-mono">
                      {{ item.fhirR4Resources.join(' / ') }}
                    </span>
                  </div>
                  <p class="text-[11px] text-zinc-300">{{ item.pocketGullSidecarRole }}</p>
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- TAB 2: Offline CHR Field Kit Simulator -->
      @if (activeTab() === 'chr_offline') {
        <div class="space-y-4 text-xs">
          <p id="chr-safe-harbor-hint" class="text-zinc-300 leading-relaxed">
            Captures Community Health Representative (CHR) home-visit vitals, <strong>SDPI</strong> point-of-care HbA1c, and
            <strong>DHAT / Electronic Dental Record (EDR)</strong> periodontal probing depth into a local store-and-forward
            HL7 FHIR R4 Bundle with zero cloud PHI egress.
          </p>

          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div class="space-y-1">
              <label for="chr-token-input" class="block text-[11px] font-semibold text-zinc-200">
                Safe Harbor Visit Token
              </label>
              <input
                id="chr-token-input"
                type="text"
                [value]="chrPatientToken()"
                [attr.aria-describedby]="'chr-safe-harbor-hint'"
                (input)="updateTextSignal(chrPatientToken, $event)"
                class="w-full min-h-[44px] px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 font-mono text-xs"
              />
            </div>

            <div class="space-y-1">
              <label for="chr-bp-sys" class="block text-[11px] font-semibold text-zinc-200">
                Blood Pressure (mmHg)
              </label>
              <div class="flex items-center gap-1.5">
                <input
                  id="chr-bp-sys"
                  type="number"
                  aria-label="Systolic Blood Pressure mmHg"
                  [value]="chrSystolicBp()"
                  (input)="updateNumberSignal(chrSystolicBp, $event)"
                  class="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 font-mono tabular-nums text-xs"
                />
                <span class="text-zinc-400 font-mono">/</span>
                <input
                  id="chr-bp-dia"
                  type="number"
                  aria-label="Diastolic Blood Pressure mmHg"
                  [value]="chrDiastolicBp()"
                  (input)="updateNumberSignal(chrDiastolicBp, $event)"
                  class="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 font-mono tabular-nums text-xs"
                />
              </div>
            </div>

            <div class="space-y-1">
              <label for="chr-a1c-input" class="block text-[11px] font-semibold text-zinc-200">
                SDPI POC HbA1c (%)
              </label>
              <input
                id="chr-a1c-input"
                type="number"
                step="0.1"
                [value]="chrHbA1c()"
                (input)="updateNumberSignal(chrHbA1c, $event)"
                class="w-full min-h-[44px] px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 font-mono tabular-nums text-xs"
              />
            </div>

            <div class="space-y-1">
              <label for="chr-ppd-input" class="block text-[11px] font-semibold text-zinc-200">
                EDR Max Pocket Depth (mm)
              </label>
              <input
                id="chr-ppd-input"
                type="number"
                step="0.5"
                [value]="chrPeriodontalMm()"
                (input)="updateNumberSignal(chrPeriodontalMm, $event)"
                class="w-full min-h-[44px] px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 font-mono tabular-nums text-xs"
              />
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <button
              type="button"
              (click)="generateOfflineChrBundle()"
              class="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-emerald-50 font-semibold text-xs border border-emerald-400/40 shadow-sm"
            >
              ➕ Enqueue Offline CHR FHIR R4 Bundle
            </button>

            @if (latestChrBundle(); as bundle) {
              <button
                type="button"
                (click)="downloadLatestChrBundleJson()"
                class="min-h-[44px] px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-emerald-300 font-mono font-semibold text-xs border border-emerald-500/40"
              >
                ⬇ Export FHIR Bundle JSON ({{ bundle.entry.length }} Entries)
              </button>
            }
          </div>

          @if (latestChrBundle(); as bundle) {
            <div class="p-3.5 rounded-xl bg-zinc-900 border border-emerald-500/30 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-bold font-mono text-emerald-300">
                  Queued Bundle ID: {{ bundle.id }}
                </span>
                <span class="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-200 text-[10px] font-mono tabular-nums">
                  {{ bundle.entry.length }} FHIR R4 Resources &bull; ZERO_CLOUD_EGRESS
                </span>
              </div>
              <pre class="max-h-56 overflow-auto p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-zinc-200">{{ latestChrBundleJson() }}</pre>
            </div>
          }
        </div>
      }

      <!-- TAB 3: Purchased/Referred Care (PRC) Continuity Generator -->
      @if (activeTab() === 'prc_referral') {
        <div class="space-y-4 text-xs">
          <p class="text-zinc-300 leading-relaxed">
            Generates a closed-loop HL7 FHIR R4 <code>ServiceRequest</code> for external specialty referrals under
            <strong>Purchased/Referred Care (PRC)</strong> so outside hospital discharge summaries return cleanly to the originating I / T / U clinic and patient PHR.
          </p>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label for="prc-priority-select" class="block text-[11px] font-semibold text-zinc-200">
                IHS PRC Medical Priority
              </label>
              <select
                id="prc-priority-select"
                [value]="prcPriority()"
                (change)="updatePrioritySignal($event)"
                class="w-full min-h-[44px] px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs font-mono"
              >
                <option value="PRIORITY_I_EMERGENT_LIFE_OR_LIMB">Priority I — Emergent / Acutely Urgent</option>
                <option value="PRIORITY_II_PREVENTIVE_AND_ACUTE">Priority II — Preventive &amp; Acute Care</option>
                <option value="PRIORITY_III_PRIMARY_AND_SPECIALTY">Priority III — Primary &amp; Specialty Care</option>
                <option value="PRIORITY_IV_CHRONIC_REHABILITATIVE">Priority IV — Chronic &amp; Rehabilitative</option>
              </select>
            </div>

            <div class="space-y-1">
              <label for="prc-specialty-input" class="block text-[11px] font-semibold text-zinc-200">
                External Specialty Requested
              </label>
              <input
                id="prc-specialty-input"
                type="text"
                [value]="prcSpecialty()"
                (input)="updateTextSignal(prcSpecialty, $event)"
                class="w-full min-h-[44px] px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs"
              />
            </div>

            <div class="space-y-1">
              <label for="prc-reason-input" class="block text-[11px] font-semibold text-zinc-200">
                Clinical Indication
              </label>
              <input
                id="prc-reason-input"
                type="text"
                [value]="prcReason()"
                (input)="updateTextSignal(prcReason, $event)"
                class="w-full min-h-[44px] px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs"
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              (click)="generatePrcReferral()"
              class="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-emerald-50 font-semibold text-xs border border-emerald-400/40 shadow-sm"
            >
              🔄 Build Closed-Loop PRC FHIR ServiceRequest
            </button>
          </div>

          @if (latestPrcRequest(); as prc) {
            <div class="p-3.5 rounded-xl bg-zinc-900 border border-emerald-500/30 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-bold font-mono text-emerald-300">
                  PRC ServiceRequest: {{ prc.id }} (FHIR Priority: {{ prc.priority | uppercase }})
                </span>
                <span class="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-200 text-[10px] font-mono">
                  PRC_CLOSED_LOOP_CUSTODY
                </span>
              </div>
              <pre class="max-h-56 overflow-auto p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-zinc-200">{{ latestPrcRequestJson() }}</pre>
            </div>
          }
        </div>
      }

      <!-- Footer Attestation -->
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800 text-[11px] text-zinc-400">
        <div>
          License: <strong class="text-zinc-200">Perpetual Zero-Cost Grant for IHS, P.L. 93-638 Tribal &amp; Title V UIO Clinics</strong>
        </div>
        <div class="text-emerald-300 font-bold font-pocketgull-mono">
          ✓ CARE &amp; OCAP Sovereign Custody &bull; HIPAA Safe Harbor §164.514
        </div>
      </div>
    </div>
  `
})
export class IhsHealthItBridgeCardComponent {
  private readonly bridgeService: IhsHealthItBridgeService;

  readonly activeTab = signal<IhsBridgeCardTab>('topology');
  readonly areaFilter = signal<AreaFilterChoice>('PORTLAND');

  readonly areaFilterOptions: ReadonlyArray<{ code: AreaFilterChoice; label: string }> = [
    { code: 'PORTLAND', label: 'Portland Area (OR/WA/ID)' },
    { code: 'OKLAHOMA_CITY', label: 'Oklahoma (PATH Pilot)' },
    { code: 'NAVAJO', label: 'Navajo (RPMS / 4DW)' },
    { code: 'ALL', label: 'All I/T/U Profiles' }
  ];

  // Offline CHR simulator form signals
  readonly chrPatientToken = signal<string>('CHR-Portland-638-Token-108');
  readonly chrPillar = signal<ItuDeliveryPillar>('TRIBAL_638');
  readonly chrArea = signal<IhsAdministrativeArea>('PORTLAND');
  readonly chrComplaint = signal<string>('Home CHR metabolic & blood pressure follow-up');
  readonly chrSystolicBp = signal<number>(132);
  readonly chrDiastolicBp = signal<number>(82);
  readonly chrHbA1c = signal<number>(8.4);
  readonly chrPeriodontalMm = signal<number>(4.5);

  readonly latestChrBundle = signal<IIhsSovereignFhirBundle | null>(null);
  readonly smartLaunchPreview = signal<ISmartAuthUrlResult | null>(null);

  // PRC Referral simulator form signals
  readonly prcPriority = signal<PrcMedicalPriority>('PRIORITY_II_PREVENTIVE_AND_ACUTE');
  readonly prcSpecialty = signal<string>('Diabetic Retinal Ophthalmology');
  readonly prcReason = signal<string>('Annual dilated retinal evaluation following SDPI HbA1c > 8.0%');
  readonly latestPrcRequest = signal<IPrcFhirServiceRequest | null>(null);

  readonly visibleProfiles = computed(() => {
    const filter = this.areaFilter();
    const all = this.bridgeService.adoptionProfiles();
    if (filter === 'ALL') {
      return all;
    }
    return all.filter(p => p.representativeRegion === filter);
  });

  readonly rpmsCrosswalk = computed(() => this.bridgeService.rpmsCrosswalk());
  readonly queuedCount = computed(() => this.bridgeService.queuedEncounterCount());

  readonly latestChrBundleJson = computed(() => {
    const bundle = this.latestChrBundle();
    return bundle ? JSON.stringify(bundle, null, 2) : '';
  });

  readonly latestPrcRequestJson = computed(() => {
    const req = this.latestPrcRequest();
    return req ? JSON.stringify(req, null, 2) : '';
  });

  constructor(customService?: IhsHealthItBridgeService) {
    if (customService) {
      this.bridgeService = customService;
    } else {
      try {
        this.bridgeService = inject(IhsHealthItBridgeService, { optional: true }) ?? new IhsHealthItBridgeService();
      } catch {
        this.bridgeService = new IhsHealthItBridgeService();
      }
    }
  }

  public setAreaFilter(area: AreaFilterChoice): void {
    this.areaFilter.set(area);
    if (area !== 'ALL') {
      this.bridgeService.selectedArea.set(area);
      this.chrArea.set(area);
    }
  }

  public previewSmartLaunch(ehrPlatform: ItuEhrPlatform): void {
    const result = this.bridgeService.buildItuSmartLaunchUrl({
      ehrPlatform,
      launchToken: `itu_preview_${ehrPlatform.toLowerCase()}`
    });
    this.smartLaunchPreview.set(result);
  }

  public generateOfflineChrBundle(): IIhsSovereignFhirBundle {
    const bundle = this.bridgeService.enqueueOfflineChrEncounter({
      patientSafeHarborToken: this.chrPatientToken(),
      pillar: this.chrPillar(),
      ihsArea: this.chrArea(),
      chiefComplaint: this.chrComplaint(),
      systolicBpMmHg: this.chrSystolicBp(),
      diastolicBpMmHg: this.chrDiastolicBp(),
      sdpiHbA1cPercent: this.chrHbA1c(),
      maxPeriodontalPocketMm: this.chrPeriodontalMm()
    });
    this.latestChrBundle.set(bundle);
    return bundle;
  }

  public generatePrcReferral(): IPrcFhirServiceRequest {
    const req = this.bridgeService.buildPrcReferralServiceRequest({
      patientSafeHarborToken: this.chrPatientToken(),
      originatingPillar: this.chrPillar(),
      ihsArea: this.chrArea(),
      priority: this.prcPriority(),
      specialtyRequested: this.prcSpecialty(),
      clinicalReason: this.prcReason()
    });
    this.latestPrcRequest.set(req);
    return req;
  }

  public downloadLatestChrBundleJson(): void {
    const bundle = this.latestChrBundle();
    if (!bundle || typeof document === 'undefined' || typeof Blob === 'undefined') {
      return;
    }
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/fhir+json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${bundle.id}.fhir.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  public updateTextSignal(target: { set: (val: string) => void }, event: Event): void {
    const el = event.target as HTMLInputElement | null;
    if (el) {
      target.set(el.value);
    }
  }

  public updateNumberSignal(target: { set: (val: number) => void }, event: Event): void {
    const el = event.target as HTMLInputElement | null;
    if (el) {
      const parsed = Number.parseFloat(el.value);
      if (Number.isFinite(parsed)) {
        target.set(parsed);
      }
    }
  }

  public updatePrioritySignal(event: Event): void {
    const el = event.target as HTMLSelectElement | null;
    if (el && el.value) {
      this.prcPriority.set(el.value as PrcMedicalPriority);
    }
  }
}
