// SPDX-License-Identifier: Apache-2.0
import { Component, ChangeDetectionStrategy, inject, output, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IndigenousHealthSovereigntyService,
  DataResidencyMode
} from '../../services/indigenous-health-sovereignty.service';

export type IndigenousHealthModalTab = 'ocap' | 'checklist' | 'fhir';

@Component({
  selector: 'app-indigenous-health-sovereignty-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-[115] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto text-zinc-100"
      role="dialog"
      aria-modal="true"
      aria-labelledby="indigenous-sovereignty-modal-title">
      <div class="relative w-full max-w-4xl bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">

        <!-- Header -->
        <div class="p-4 sm:p-6 bg-zinc-900/95 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-xl bg-amber-950/70 border border-amber-500/50 flex items-center justify-center shrink-0" aria-hidden="true">
              <svg viewBox="0 0 48 48" class="w-8 h-8" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="24" cy="24" r="20" stroke="#f59e0b" stroke-width="2" />
                <circle cx="24" cy="24" r="13" stroke="#10b981" stroke-width="1.5" stroke-dasharray="3 3" />
                <path d="M24 8V40M8 24H40" stroke="#fbbf24" stroke-width="1.5" stroke-linecap="round" />
                <circle cx="24" cy="24" r="4" fill="#10b981" />
              </svg>
            </div>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 id="indigenous-sovereignty-modal-title" class="text-base sm:text-lg font-bold tracking-tight text-zinc-100">
                  Indigenous Data Sovereignty (OCAP® &amp; CARE) &amp; Cultural Safety
                </h2>
                <span class="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40 text-[11px] font-mono font-bold tabular-nums">
                  OCAP® {{ sovereigntyService.ocapReadinessScore() }}%
                </span>
              </div>
              <p class="text-xs text-zinc-400 mt-0.5">
                First Nations OCAP® &amp; CARE Data Custody, Two-Eyed Seeing Clinical Guardrails, and HL7 FHIR R4 Consent Provenance
              </p>
            </div>
          </div>

          <button
            type="button"
            (click)="close.emit()"
            class="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white flex items-center justify-center text-sm font-bold border border-zinc-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label="Close Indigenous Data Sovereignty dialog">
            ✕
          </button>
        </div>

        <!-- 3-Tab Filter Bar -->
        <div class="px-4 sm:px-6 pt-3 pb-2 bg-zinc-900/60 border-b border-zinc-800 flex flex-wrap gap-2 shrink-0" role="tablist" aria-label="Indigenous Data Sovereignty sections">
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'ocap'"
            (click)="activeTab.set('ocap')"
            [class.bg-amber-600]="activeTab() === 'ocap'"
            [class.text-zinc-950]="activeTab() === 'ocap'"
            [class.border-amber-400]="activeTab() === 'ocap'"
            [class.bg-zinc-900]="activeTab() !== 'ocap'"
            [class.text-zinc-300]="activeTab() !== 'ocap'"
            [class.border-zinc-700]="activeTab() !== 'ocap'"
            class="min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
            1. OCAP® &amp; CARE Controls
          </button>

          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'checklist'"
            (click)="activeTab.set('checklist')"
            [class.bg-amber-600]="activeTab() === 'checklist'"
            [class.text-zinc-950]="activeTab() === 'checklist'"
            [class.border-amber-400]="activeTab() === 'checklist'"
            [class.bg-zinc-900]="activeTab() !== 'checklist'"
            [class.text-zinc-300]="activeTab() !== 'checklist'"
            [class.border-zinc-700]="activeTab() !== 'checklist'"
            class="min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
            2. Cultural Safety ({{ sovereigntyService.checklistProgress().completed }}/{{ sovereigntyService.checklistProgress().total }})
          </button>

          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'fhir'"
            (click)="activeTab.set('fhir')"
            [class.bg-amber-600]="activeTab() === 'fhir'"
            [class.text-zinc-950]="activeTab() === 'fhir'"
            [class.border-amber-400]="activeTab() === 'fhir'"
            [class.bg-zinc-900]="activeTab() !== 'fhir'"
            [class.text-zinc-300]="activeTab() !== 'fhir'"
            [class.border-zinc-700]="activeTab() !== 'fhir'"
            class="min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
            3. FHIR R4 Consent Export
          </button>
        </div>

        <!-- Body -->
        <div class="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">

          <!-- TAB 1: OCAP & CARE -->
          @if (activeTab() === 'ocap') {
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              @for (pillar of sovereigntyService.ocapPillarStatuses(); track pillar.code) {
                <div class="p-4 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="w-7 h-7 rounded-lg bg-amber-950 text-amber-300 border border-amber-500/40 flex items-center justify-center font-mono font-bold text-xs">
                        {{ pillar.code }}
                      </span>
                      <span class="text-sm font-bold text-zinc-100">{{ pillar.name }}</span>
                    </div>
                    <span
                      [class.bg-emerald-950]="pillar.active"
                      [class.text-emerald-300]="pillar.active"
                      [class.border-emerald-500/40]="pillar.active"
                      [class.bg-amber-950]="!pillar.active"
                      [class.text-amber-300]="!pillar.active"
                      [class.border-amber-500/40]="!pillar.active"
                      class="px-2 py-0.5 rounded border text-[10px] font-mono font-bold">
                      {{ pillar.status }}
                    </span>
                  </div>
                  <p class="text-xs text-zinc-300 leading-relaxed">{{ pillar.summary }}</p>
                </div>
              }
            </div>

            <!-- Interactive Sovereignty Controls -->
            <div class="p-5 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
                  Active OCAP® &amp; CARE Data Sovereignty Controls
                </h3>
                <span class="text-[11px] text-zinc-400">
                  OCAP® is a registered trademark of FNIGC
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="ocap-steward-input" class="block text-xs font-semibold text-zinc-300 mb-1">
                    Community / Patient Data Steward
                  </label>
                  <input
                    id="ocap-steward-input"
                    type="text"
                    [ngModel]="sovereigntyService.governanceState().communityStewardName"
                    (ngModelChange)="sovereigntyService.updateGovernance({ communityStewardName: $event })"
                    class="w-full min-h-[44px] px-3 py-2 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400" />
                </div>

                <div>
                  <label for="ocap-residency-select" class="block text-xs font-semibold text-zinc-300 mb-1">
                    Possession / Data Residency Posture
                  </label>
                  <select
                    id="ocap-residency-select"
                    [ngModel]="sovereigntyService.governanceState().dataResidencyMode"
                    (ngModelChange)="setResidencyMode($event)"
                    class="w-full min-h-[44px] px-3 py-2 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400">
                    <option value="device-only">Device-Only Encrypted Custody (Zero Server PHI)</option>
                    <option value="community-enclave">Nation / Community Sovereign Enclave</option>
                    <option value="ephemeral-zero-persist">Ephemeral Session (Zero Persistence)</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label class="flex items-start gap-3 p-3 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    [checked]="sovereigntyService.governanceState().blockSecondaryResearchByDefault"
                    (change)="toggleGovernanceFlag('blockSecondaryResearchByDefault')"
                    class="mt-0.5 w-4 h-4 accent-emerald-500" />
                  <span class="text-xs text-zinc-200 leading-snug">
                    <strong class="block text-zinc-100">Block Secondary Research &amp; AI Training</strong>
                    Deny secondary use by default unless affirmative community consent is recorded.
                  </span>
                </label>

                <label class="flex items-start gap-3 p-3 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    [checked]="sovereigntyService.governanceState().ocapEnforcementActive"
                    (change)="toggleGovernanceFlag('ocapEnforcementActive')"
                    class="mt-0.5 w-4 h-4 accent-emerald-500" />
                  <span class="text-xs text-zinc-200 leading-snug">
                    <strong class="block text-zinc-100">Attach OCAP®/CARE Consent to FHIR R4 Exports</strong>
                    Embed FHIR R4 Consent &amp; provenance tags in every exported clinical bundle.
                  </span>
                </label>
              </div>
            </div>
          }

          <!-- TAB 2: CULTURAL SAFETY CHECKLIST -->
          @if (activeTab() === 'checklist') {
            <div class="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 class="text-sm font-bold text-zinc-100">
                  Two-Eyed Seeing (Etuaptmumk) &amp; Cultural Safety Encounter Checklist
                </h3>
                <p class="text-xs text-zinc-400 mt-0.5">
                  Reflective clinician guardrails—cultural safety is determined by the Indigenous patient and community receiving care, never self-certified by software.
                </p>
              </div>
              <div class="flex items-center gap-2">
                <span class="px-2.5 py-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-bold tabular-nums">
                  {{ sovereigntyService.checklistProgress().percent }}% Reviewed
                </span>
                <button
                  type="button"
                  (click)="sovereigntyService.resetChecklist()"
                  class="min-h-[44px] px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold border border-zinc-700 cursor-pointer">
                  Reset
                </button>
              </div>
            </div>

            <div class="space-y-3">
              @for (item of sovereigntyService.culturalSafetyChecklist(); track item.id) {
                <button
                  type="button"
                  (click)="sovereigntyService.toggleChecklistItem(item.id)"
                  [attr.aria-pressed]="item.checked"
                  class="w-full text-left p-4 rounded-xl border transition flex items-start gap-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  [class.bg-emerald-950/25]="item.checked"
                  [class.border-emerald-500/40]="item.checked"
                  [class.bg-zinc-900/70]="!item.checked"
                  [class.border-zinc-800]="!item.checked">
                  <span
                    class="w-6 h-6 rounded-md border flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                    [class.bg-emerald-500]="item.checked"
                    [class.text-zinc-950]="item.checked"
                    [class.border-emerald-400]="item.checked"
                    [class.bg-zinc-950]="!item.checked"
                    [class.text-zinc-500]="!item.checked"
                    [class.border-zinc-700]="!item.checked"
                    aria-hidden="true">
                    {{ item.checked ? '✓' : '' }}
                  </span>
                  <div class="space-y-1">
                    <div class="text-sm font-bold text-zinc-100">{{ item.title }}</div>
                    <p class="text-xs text-zinc-300 leading-relaxed">{{ item.guidance }}</p>
                  </div>
                </button>
              }
            </div>
          }

          <!-- TAB 3: FHIR R4 GOVERNANCE EXPORT -->
          @if (activeTab() === 'fhir') {
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 class="text-sm font-bold text-zinc-100">HL7 FHIR R4 OCAP® &amp; CARE Consent Resource</h3>
                <p class="text-xs text-zinc-400 mt-0.5">
                  Automatically embedded in PocketGull FHIR R4 Document Bundles when OCAP® enforcement is active.
                </p>
              </div>
              <button
                type="button"
                (click)="copyFhirConsent()"
                class="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-zinc-950 font-bold text-xs transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300">
                {{ copyFeedback() || 'Copy FHIR R4 Consent JSON' }}
              </button>
            </div>

            <pre class="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-emerald-200 overflow-x-auto leading-relaxed max-h-[340px]">{{ fhirConsentJson() }}</pre>
          }

        </div>

        <!-- Footer -->
        <div class="p-4 bg-zinc-900/95 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p class="text-[11px] text-zinc-400">
            Aligned with First Nations OCAP® Principles, CARE Principles (GIDA), UNDRIP Art. 24 &amp; 31, and ACA §1557.
          </p>
          <button
            type="button"
            (click)="close.emit()"
            class="min-h-[44px] px-5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold border border-zinc-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
            Done
          </button>
        </div>

      </div>
    </div>
  `
})
export class IndigenousHealthSovereigntyModalComponent {
  readonly sovereigntyService = inject(IndigenousHealthSovereigntyService);
  readonly close = output<void>();

  readonly activeTab = signal<IndigenousHealthModalTab>('ocap');
  readonly copyFeedback = signal<string>('');

  readonly fhirConsentJson = computed(() =>
    JSON.stringify(this.sovereigntyService.buildFhirOcapConsentResource(), null, 2)
  );

  setResidencyMode(mode: DataResidencyMode): void {
    this.sovereigntyService.updateGovernance({ dataResidencyMode: mode });
  }

  toggleGovernanceFlag(
    key: 'blockSecondaryResearchByDefault' | 'ocapEnforcementActive'
  ): void {
    const current = this.sovereigntyService.governanceState()[key];
    this.sovereigntyService.updateGovernance({ [key]: !current });
  }

  copyFhirConsent(): void {
    const payload = this.fhirConsentJson();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(payload).catch(() => {});
    }
    this.copyFeedback.set('✓ Copied FHIR Consent JSON');
    setTimeout(() => this.copyFeedback.set(''), 2500);
  }
}
