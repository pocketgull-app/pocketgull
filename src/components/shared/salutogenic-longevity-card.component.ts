// SPDX-License-Identifier: Apache-2.0
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ICareTaskItem, IPatient } from '../../services/patient.types';
import { DeprescribingDepuratorService } from '../../services/deprescribing-depurator.service';
import {
  buildDeprescribingReviewTask,
  computeSalutogenicLongevity,
  IDeprescribingPrompt,
  ReserveStatus,
} from '../../services/salutogenic-longevity.utils';

/**
 * Displays Antonovsky's 4-slot Protective Reserves (GRR), Via Negativa deprescribing
 * discussion prompts, and a non-shaming 3-item Low-Energy Day Floor (FDA 520(o) CDS).
 */
@Component({
  selector: 'app-salutogenic-longevity-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <!-- Section 1: Protective Reserves (Antonovsky GRR — 4 Slots) -->
      <section
        aria-label="Protective Reserves"
        class="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Protective Reserves (Antonovsky GRR)
            </h3>
            <p class="text-xs text-zinc-600 dark:text-zinc-400">
              Buffers that absorb life's shocks alongside disease risk — choose one lever per month.
            </p>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-mono tabular-nums bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
            4 slots
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          @for (slot of snapshot().reserves; track slot.id) {
            <article class="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/70 p-3.5 space-y-2">
              <div class="flex items-start justify-between gap-2">
                <h4 class="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {{ slot.label }}
                </h4>
                <span
                  class="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0"
                  [class]="statusBadgeClass(slot.status)">
                  {{ statusLabel(slot.status) }}
                </span>
              </div>
              <p class="text-[11px] font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                {{ slot.metricText }}
              </p>
              <p class="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {{ slot.nextBufferAction }}
              </p>
              <p class="text-[11px] text-zinc-600 dark:text-zinc-400">
                <span class="font-medium text-emerald-700 dark:text-emerald-300">Low-energy floor:</span>
                {{ slot.lowEnergyFloor }}
              </p>
            </article>
          }
        </div>
      </section>

      <!-- Section 2: Deprescribing & Via Negativa Review -->
      <section
        aria-label="Deprescribing and Regimen Simplification Review"
        class="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Deprescribing &amp; Via Negativa Review
            </h3>
            <p class="text-xs text-zinc-600 dark:text-zinc-400">
              FDA 520(o) clinician discussion prompts — never stop or taper prescriptions without licensed prescriber guidance.
            </p>
          </div>
          <div class="flex items-center gap-2 text-[11px] font-mono tabular-nums">
            <span class="px-2.5 py-1 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
              {{ snapshot().medicationCount }} meds
            </span>
            <span
              class="px-2.5 py-1 rounded-full border"
              [class]="snapshot().anticholinergicBurdenScore >= 3
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'">
              ACB {{ snapshot().anticholinergicBurdenScore }}
            </span>
          </div>
        </div>

        @if (snapshot().deprescribingPrompts.length === 0) {
          <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
            Lean regimen detected — no STOPP, prescribing cascade, CYP2D6, or high anticholinergic burden signals flagged.
          </div>
        } @else {
          <ul class="space-y-3">
            @for (prompt of snapshot().deprescribingPrompts; track prompt.id) {
              <li class="rounded-xl border border-amber-500/30 bg-zinc-100/70 dark:bg-zinc-900/70 p-3.5 space-y-2">
                <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div class="space-y-1 min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {{ prompt.title }}
                      </span>
                      <span class="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                        {{ prompt.category }}
                      </span>
                    </div>
                    <p class="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {{ prompt.rationale }}
                    </p>
                    <p class="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                      <strong>Ask clinician:</strong> {{ prompt.discussionPrompt }}
                    </p>
                  </div>

                  <button
                    type="button"
                    (click)="onScheduleReview(prompt)"
                    [disabled]="isPromptScheduled(prompt.id)"
                    class="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    [class]="isPromptScheduled(prompt.id)
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                      : 'border-emerald-500/40 bg-emerald-600/10 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-600/20'">
                    {{ isPromptScheduled(prompt.id) ? '✓ Added to Care Schedule' : '+ Schedule Clinician Review' }}
                  </button>
                </div>
              </li>
            }
          </ul>
        }
      </section>

      <!-- Section 3: Low-Energy Day Floor -->
      <section
        aria-label="Low-Energy Day Floor"
        class="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4 sm:p-5 space-y-3">
        <div>
          <h3 class="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Low-Energy Day Floor
          </h3>
          <p class="text-xs text-zinc-600 dark:text-zinc-400">
            Minimum-effective steps designed for tired, high-pain, or busy days — keeping momentum with dignity.
          </p>
        </div>

        <ol class="space-y-2">
          @for (step of snapshot().lowEnergyDayFloor; track step; let idx = $index) {
            <li class="flex items-start gap-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/70 px-3.5 py-2.5 text-xs text-zinc-800 dark:text-zinc-200">
              <span class="font-mono tabular-nums text-[11px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5">
                0{{ idx + 1 }}
              </span>
              <span class="leading-relaxed">{{ step }}</span>
            </li>
          }
        </ol>
      </section>
    </div>
  `,
})
export class SalutogenicLongevityCardComponent {
  private depurator = inject(DeprescribingDepuratorService);

  readonly patient = input<IPatient | null>(null);
  readonly scheduleReview = output<ICareTaskItem>();
  readonly scheduledPromptIds = signal<Set<string>>(new Set());

  readonly snapshot = computed(() => {
    const p = this.patient();
    const medNames = (p?.medications ?? []).map((m) => `${m.name ?? ''} ${m.value ?? ''}`.trim());
    const audit = this.depurator.analyzeMedicationList(medNames, p?.age ?? 50);
    return computeSalutogenicLongevity(p, audit);
  });

  isPromptScheduled(promptId: string): boolean {
    if (this.scheduledPromptIds().has(promptId)) {
      return true;
    }
    const targetTaskId = `cs_deprescribe_${promptId}`;
    return (this.patient()?.careSchedule ?? []).some((t) => t.id === targetTaskId);
  }

  onScheduleReview(prompt: IDeprescribingPrompt): void {
    const task = buildDeprescribingReviewTask(prompt);
    this.scheduledPromptIds.update((prev) => {
      const next = new Set(prev);
      next.add(prompt.id);
      return next;
    });
    this.scheduleReview.emit(task);
  }

  statusLabel(status: ReserveStatus): string {
    switch (status) {
      case 'priority':
        return 'Priority';
      case 'watch':
        return 'Watch';
      default:
        return 'Strong';
    }
  }

  statusBadgeClass(status: ReserveStatus): string {
    switch (status) {
      case 'priority':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30';
      case 'watch':
        return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30';
      default:
        return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30';
    }
  }
}
