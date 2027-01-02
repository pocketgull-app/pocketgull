import { Component, computed, input, output, signal } from '@angular/core';
import { CareTaskOwner, ICareTaskItem } from '../../services/patient.types';
import { buildCareScheduleIcs } from '../../services/salutogenic-longevity.utils';

export type CareScheduleFilter = 'all' | CareTaskOwner | 'attention';

/**
 * Displays a patient's upcoming FHIR R4-aligned care schedule and follow-up milestones
 * for licensed clinician review and patient coordination (FDA 520(o) Non-Device CDS).
 */
@Component({
  selector: 'app-care-schedule-card',
  standalone: true,
  template: `
    <section
      aria-label="Care Schedule and Follow-up Milestones"
      class="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-4 sm:p-5 space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 class="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Care Schedule &amp; Milestones
          </h3>
          <p class="text-xs text-zinc-600 dark:text-zinc-400">
            FHIR R4 CarePlan / Task tracking for clinician review — never replaces licensed medical judgment.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
          @if (overdueCount() > 0) {
            <span class="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
              {{ overdueCount() }} overdue
            </span>
          }
          <span class="px-2.5 py-1 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
            {{ completedCount() }}/{{ tasks().length }} done
          </span>
          <button
            type="button"
            (click)="exportIcs()"
            [disabled]="openTaskCount() === 0"
            aria-label="Export open care schedule milestones as calendar file"
            class="min-h-[44px] px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
            Export .ics
          </button>
        </div>
      </div>

      <div class="flex flex-wrap gap-2" role="tablist" aria-label="Filter care tasks">
        @for (opt of filterOptions; track opt.id) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeFilter() === opt.id"
            (click)="activeFilter.set(opt.id)"
            class="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            [class]="activeFilter() === opt.id
              ? 'bg-emerald-600/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-200'
              : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'">
            {{ opt.label }}
          </button>
        }
      </div>

      @if (filteredTasks().length === 0) {
        <p class="text-xs text-zinc-600 dark:text-zinc-400 py-4 text-center">
          No scheduled milestones match this filter.
        </p>
      } @else {
        <ul class="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
          @for (task of filteredTasks(); track task.id) {
            <li class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="space-y-1 min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-semibold text-zinc-900 dark:text-zinc-100" [class.line-through]="task.status === 'completed'" [class.opacity-60]="task.status === 'completed'">
                    {{ task.title }}
                  </span>
                  <span class="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-md font-mono"
                    [class]="statusBadgeClass(task.status)">
                    {{ formatStatus(task.status) }}
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                  <span class="font-mono tabular-nums">Due {{ task.dueDate }}</span>
                  <span class="capitalize">{{ task.owner }}</span>
                  <span class="capitalize">{{ task.cadence }}</span>
                  @if (task.targetMetric) {
                    <span class="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                      Target: {{ task.targetMetric }}
                    </span>
                  }
                </div>
                @if (task.lowEnergyFloor) {
                  <p class="text-[11px] text-zinc-600 dark:text-zinc-400">
                    <span class="font-medium text-emerald-700 dark:text-emerald-300">Low-energy floor:</span> {{ task.lowEnergyFloor }}
                  </p>
                }
              </div>

              <button
                type="button"
                (click)="toggleTask.emit(task.id)"
                [attr.aria-label]="(task.status === 'completed' ? 'Reopen task: ' : 'Mark task complete: ') + task.title"
                class="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                [class]="task.status === 'completed'
                  ? 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  : 'border-emerald-500/40 bg-emerald-600/10 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-600/20'">
                {{ task.status === 'completed' ? 'Reopen' : 'Mark Done' }}
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `
})
export class CareScheduleCardComponent {
  readonly tasks = input<ICareTaskItem[]>([]);
  readonly toggleTask = output<string>();
  readonly activeFilter = signal<CareScheduleFilter>('all');

  readonly filterOptions: ReadonlyArray<{ id: CareScheduleFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'attention', label: 'Due / Overdue' },
    { id: 'clinician', label: 'Clinician' },
    { id: 'patient', label: 'Patient' }
  ];

  readonly overdueCount = computed(() =>
    this.tasks().filter((t) => t.status === 'overdue').length
  );

  readonly completedCount = computed(() =>
    this.tasks().filter((t) => t.status === 'completed').length
  );

  readonly openTaskCount = computed(() =>
    this.tasks().filter((t) => t.status !== 'completed').length
  );

  readonly filteredTasks = computed(() => {
    const filter = this.activeFilter();
    const list = [...this.tasks()];
    const filtered = list.filter((t) => {
      if (filter === 'all') return true;
      if (filter === 'attention') return t.status === 'overdue' || t.status === 'pending-review';
      return t.owner === filter;
    });
    const priority: Record<ICareTaskItem['status'], number> = {
      overdue: 0,
      'pending-review': 1,
      scheduled: 2,
      completed: 3
    };
    return filtered.sort((a, b) => priority[a.status] - priority[b.status] || a.dueDate.localeCompare(b.dueDate));
  });

  formatStatus(status: ICareTaskItem['status']): string {
    if (status === 'pending-review') return 'Pending Review';
    return status;
  }

  exportIcs(): void {
    if (this.openTaskCount() === 0 || typeof document === 'undefined' || typeof URL === 'undefined') {
      return;
    }
    const payload = buildCareScheduleIcs(this.tasks());
    const blob = new Blob([payload], { type: 'text/calendar;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = 'pocketgull-care-schedule.ics';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  statusBadgeClass(status: ICareTaskItem['status']): string {
    switch (status) {
      case 'overdue':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30';
      case 'pending-review':
        return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30';
      case 'completed':
        return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30';
      default:
        return 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-300/60 dark:border-zinc-700';
    }
  }
}
