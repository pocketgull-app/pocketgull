import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  CareTeamShiftRole,
  RoleShiftReadinessService
} from '../../services/role-shift-readiness.service';
import { KssScore, PassScore } from '../../services/circadian-sleepiness.service';

@Component({
  selector: 'app-role-shift-handoff-shield',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      aria-label="Cross-Role Shift Outcome and Non-Punitive Burnout Safety Shield"
      class="p-4 sm:p-5 rounded-2xl bg-zinc-950 border border-teal-500/35 text-zinc-100 space-y-4 font-sans [overflow-wrap:anywhere]">

      <!-- Header & Outgoing MD Strain Status -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-zinc-800 pb-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-mono font-bold uppercase tracking-wider text-teal-300">
              Cross-Role Shift Outcome &amp; Burnout Shield
            </span>
            <span
              class="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border"
              [class]="shiftService.outgoingDoctorStrain() === 'high-risk'
                ? 'bg-rose-950 text-rose-200 border-rose-500/50'
                : shiftService.outgoingDoctorStrain() === 'caution'
                  ? 'bg-amber-950 text-amber-200 border-amber-500/50'
                  : 'bg-emerald-950 text-emerald-200 border-emerald-500/50'">
              Outgoing MD Shift: {{ shiftService.outgoingDoctorStrain() | uppercase }}
              (KSS {{ shiftService.startKss() }}&rarr;{{ shiftService.endKss() }})
            </span>
          </div>
          <p class="text-xs text-zinc-300 mt-1">
            When a physician finishes a high-strain shift, downstream Nurse, Pharmacist, and Caregiver components automatically adapt to catch fatigue errors without punitive tracking.
          </p>
        </div>

        <button
          type="button"
          (click)="recordHandoff()"
          class="px-3.5 py-2 rounded-xl bg-teal-300 hover:bg-teal-200 text-zinc-950 font-mono font-bold text-xs transition motion-reduce:transition-none cursor-pointer shrink-0 border border-teal-200">
          Sign Out Shift &amp; Arm Team Shield
        </button>
      </div>

      <!-- 4-Role Switcher (WCAG AAA Contrast > 8.5:1) -->
      <div
        role="tablist"
        aria-label="Care team role display selector"
        class="grid grid-cols-2 lg:grid-cols-4 gap-1.5 p-1 bg-zinc-900 rounded-xl border border-zinc-800 text-xs font-mono font-bold">
        @for (tab of roleTabs; track tab.id) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="shiftService.activeRole() === tab.id"
            [attr.aria-label]="tab.shortLabel + ' role view'"
            (click)="shiftService.selectRole(tab.id)"
            [class]="shiftService.activeRole() === tab.id
              ? 'py-2 px-2.5 rounded-lg bg-zinc-950 text-teal-300 border border-teal-500/50 transition motion-reduce:transition-none cursor-pointer flex items-center justify-center gap-1.5'
              : 'py-2 px-2.5 rounded-lg text-zinc-200 hover:bg-zinc-800/80 transition motion-reduce:transition-none cursor-pointer flex items-center justify-center gap-1.5'">
            <span aria-hidden="true">{{ tab.icon }}</span>
            <span>{{ tab.shortLabel }}</span>
          </button>
        }
      </div>

      <!-- Act I & Act II: 1-Tap Role Micro-Measure (Zero 16-Item Survey Fatigue) -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <!-- Outgoing MD Shift Outcome Controls -->
        <div class="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2">
          <div class="flex items-center justify-between font-mono">
            <span class="font-bold text-zinc-200 uppercase">1. Outgoing Physician Shift Outcome</span>
            <span class="text-teal-300 font-bold">{{ shiftService.pajamaMinutesAvoided() }}m Pajama Time Saved</span>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <div class="flex items-center gap-1.5 text-zinc-200 font-mono">
              <label for="pg-shift-end-kss">End KSS (1–9):</label>
              <input
                id="pg-shift-end-kss"
                type="range"
                min="1"
                max="9"
                step="1"
                [value]="shiftService.endKss()"
                (input)="onEndKssInput($event)"
                class="w-24 accent-teal-400 cursor-pointer" />
              <strong class="text-white">{{ shiftService.endKss() }}/9</strong>
            </div>
            <div class="flex items-center gap-1.5 text-zinc-200 font-mono">
              <label for="pg-shift-late-orders">Late Orders:</label>
              <input
                id="pg-shift-late-orders"
                type="range"
                min="0"
                max="12"
                step="1"
                [value]="shiftService.highAcuityOrderCount()"
                (input)="onLateOrdersInput($event)"
                class="w-20 accent-teal-400 cursor-pointer" />
              <strong class="text-white">{{ shiftService.highAcuityOrderCount() }}</strong>
            </div>
          </div>
        </div>

        <!-- Active Role Tailored Micro-Measure -->
        <div class="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2">
          <div class="flex items-center justify-between font-mono">
            <span class="font-bold text-zinc-200 uppercase">2. {{ shiftService.activeRoleProfile().primaryMeasureName }}</span>
          </div>
          <p class="font-mono text-teal-300 font-bold">
            {{ shiftService.activeRoleProfile().primaryMeasureValueLabel }}
          </p>

          @if (shiftService.activeRole() === 'nurse') {
            <div class="flex items-center gap-2 text-zinc-200 font-mono">
              <label for="pg-shift-ward-db">Ward dBA (Huush):</label>
              <input
                id="pg-shift-ward-db"
                type="range"
                min="40"
                max="85"
                step="1"
                [value]="shiftService.nurseWardDb()"
                (input)="onWardDbInput($event)"
                class="w-28 accent-teal-400 cursor-pointer" />
              <strong class="text-white">{{ shiftService.nurseWardDb() }} dBA</strong>
            </div>
          } @else if (shiftService.activeRole() === 'pharmacist') {
            <div class="flex items-center gap-2 text-zinc-200 font-mono">
              <label for="pg-shift-pass-score">Penn PASS Vigilance (1–7):</label>
              <input
                id="pg-shift-pass-score"
                type="range"
                min="1"
                max="7"
                step="1"
                [value]="shiftService.pharmacistPassScore()"
                (input)="onPassInput($event)"
                class="w-28 accent-teal-400 cursor-pointer" />
              <strong class="text-white">{{ shiftService.pharmacistPassScore() }}/7</strong>
            </div>
          } @else if (shiftService.activeRole() === 'caregiver_ems') {
            <div class="flex items-center gap-2 text-zinc-200 font-mono">
              <label for="pg-shift-respite-load">4-Item Respite Load (0–12):</label>
              <input
                id="pg-shift-respite-load"
                type="range"
                min="0"
                max="12"
                step="1"
                [value]="shiftService.caregiverBurdenScore()"
                (input)="onBurdenInput($event)"
                class="w-28 accent-teal-400 cursor-pointer" />
              <strong class="text-white">{{ shiftService.caregiverBurdenScore() }}/12</strong>
            </div>
          }
        </div>
      </div>

      <!-- Act III: 4-Slot Adaptive Component Display Preview (WM_SLOT_MAX = 4) -->
      <div class="p-3.5 rounded-xl bg-zinc-900/70 border border-teal-500/30 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
          <h4 class="text-xs font-mono font-bold text-white uppercase">
            3. Adaptive Component Display: {{ shiftService.activeRoleProfile().adaptivePreviewHeadline }}
          </h4>
          <span class="px-2 py-0.5 rounded bg-zinc-950 text-teal-300 border border-teal-500/40 text-[10px] font-mono font-bold">
            4-Slot Working Memory Ceiling Enforced
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          @for (slotText of shiftService.activeRoleProfile().adaptivePreviewItems; track slotText) {
            <div class="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-100 leading-snug">
              {{ slotText }}
            </div>
          }
        </div>
      </div>

      <!-- Slot 4: Quiet Workshop Non-Punitive Attestation & Handoff Receipt -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px] font-mono text-zinc-300">
        <span>
          🛡️ Quiet Workshop Invariant: Adapts UI safety scaffolding only • 0 ePHI • 0 HR/RVU surveillance
        </span>
        @if (shiftService.lastHandoffReceipt(); as receipt) {
          <span class="text-emerald-300 font-bold">
            ✓ Handoff {{ receipt.handoffId }} armed (ΔKSS {{ receipt.kssDelta >= 0 ? '+' : '' }}{{ receipt.kssDelta }})
          </span>
        }
      </div>
    </section>
  `
})
export class RoleShiftHandoffShieldComponent {
  readonly shiftService = inject(RoleShiftReadinessService);

  readonly roleTabs: ReadonlyArray<{ id: CareTeamShiftRole; shortLabel: string; icon: string }> = [
    { id: 'physician', shortLabel: 'Physician', icon: '🩺' },
    { id: 'nurse', shortLabel: 'Bedside Nurse', icon: '🏥' },
    { id: 'pharmacist', shortLabel: 'Pharmacist', icon: '💊' },
    { id: 'caregiver_ems', shortLabel: 'Caregiver / EMS', icon: '🤝' }
  ];

  onEndKssInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (val >= 1 && val <= 9) {
      this.shiftService.endKss.set(val as KssScore);
    }
  }

  onLateOrdersInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(val)) {
      this.shiftService.highAcuityOrderCount.set(Math.max(0, Math.min(20, Math.round(val))));
    }
  }

  onWardDbInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(val)) {
      this.shiftService.nurseWardDb.set(Math.max(35, Math.min(95, Math.round(val))));
    }
  }

  onPassInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (val >= 1 && val <= 7) {
      this.shiftService.pharmacistPassScore.set(val as PassScore);
    }
  }

  onBurdenInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(val)) {
      this.shiftService.caregiverBurdenScore.set(Math.max(0, Math.min(12, Math.round(val))));
    }
  }

  async recordHandoff(): Promise<void> {
    await this.shiftService.submitNonPunitiveHandoff();
  }
}
