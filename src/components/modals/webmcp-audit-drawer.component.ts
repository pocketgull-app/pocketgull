// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2026 PocketGull LLC & The PocketGull Project Authors

import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ProviderDisposition, WebMcpClinicalBridgeService } from '../../services/webmcp-clinical-bridge.service';

@Component({
  selector: 'app-webmcp-audit-drawer',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-[9998] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-end sm:justify-center p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="webmcp-audit-drawer-title"
      (click)="close.emit()"
    >
      <section
        class="w-full max-w-5xl max-h-[88dvh] bg-zinc-950 text-zinc-100 border border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        (click)="$event.stopPropagation()"
      >
        <header class="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-zinc-800 bg-zinc-900/80 shrink-0">
          <div class="min-w-0">
            <h2 id="webmcp-audit-drawer-title" class="text-sm font-bold uppercase tracking-widest text-teal-300">
              WebMCP Audit &amp; Draft Drawer
            </h2>
            <p class="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
              HIPAA § 164.312(b) SHA-256 Chain • {{ auditEntries().length }} Audit Events • {{ drafts().length }} Staged Drafts
            </p>
          </div>
          <button
            type="button"
            (click)="close.emit()"
            aria-label="Close WebMCP Audit Drawer"
            class="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            Close
          </button>
        </header>

        <div class="flex flex-wrap items-center gap-2 px-5 py-2.5 border-b border-zinc-800 bg-zinc-950 shrink-0">
          <span class="text-[11px] uppercase tracking-wider text-zinc-500 font-mono mr-1">Disposition:</span>
          @for (filter of dispositionFilters; track filter) {
            <button
              type="button"
              (click)="activeDisposition.set(filter)"
              class="min-h-[44px] px-3.5 rounded-xl border text-xs font-mono font-semibold uppercase tracking-wide cursor-pointer transition-colors"
              [class.bg-teal-950]="activeDisposition() === filter"
              [class.text-teal-200]="activeDisposition() === filter"
              [class.border-teal-600]="activeDisposition() === filter"
              [class.bg-zinc-900]="activeDisposition() !== filter"
              [class.text-zinc-400]="activeDisposition() !== filter"
              [class.border-zinc-800]="activeDisposition() !== filter"
            >
              {{ filter }}
            </button>
          }
        </div>

        <div class="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-zinc-800">
          <div class="p-4 sm:p-5 space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-widest text-zinc-300 font-mono">
              Live CDS Audit Chain
            </h3>
            @if (filteredAuditEntries().length === 0) {
              <p class="text-xs text-zinc-500 font-mono py-6 border border-dashed border-zinc-800 rounded-2xl text-center">
                No matching WebMCP CDS audit events recorded yet.
              </p>
            } @else {
              @for (entry of filteredAuditEntries(); track entry.auditId) {
                <article class="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-mono font-bold text-zinc-100 truncate">{{ entry.toolName }}</span>
                    <span
                      class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold uppercase border"
                      [class.bg-emerald-950]="entry.providerDisposition === 'accepted'"
                      [class.text-emerald-300]="entry.providerDisposition === 'accepted'"
                      [class.border-emerald-700]="entry.providerDisposition === 'accepted'"
                      [class.bg-amber-950]="entry.providerDisposition === 'modified'"
                      [class.text-amber-300]="entry.providerDisposition === 'modified'"
                      [class.border-amber-700]="entry.providerDisposition === 'modified'"
                      [class.bg-rose-950]="entry.providerDisposition === 'dismissed'"
                      [class.text-rose-300]="entry.providerDisposition === 'dismissed'"
                      [class.border-rose-700]="entry.providerDisposition === 'dismissed'"
                    >
                      {{ entry.providerDisposition }}
                    </span>
                  </div>
                  <div class="text-[11px] text-zinc-400 font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>origin: {{ entry.agentOrigin }}</span>
                    <span>enc: {{ entry.encounterId }}</span>
                  </div>
                  <div class="text-[11px] text-zinc-500 font-mono break-all">
                    refs: {{ entry.resourceRefs.join(', ') || 'none' }}
                  </div>
                  <div class="text-[10px] text-teal-400/90 font-mono tabular-nums flex items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
                    <span>sha256: {{ entry.auditHash.slice(0, 16) }}…</span>
                    <span class="text-zinc-500">{{ entry.timestampUtc }}</span>
                  </div>
                </article>
              }
            }
          </div>

          <div class="p-4 sm:p-5 space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-widest text-zinc-300 font-mono">
              Staged Clinical Drafts
            </h3>
            @if (drafts().length === 0) {
              <p class="text-xs text-zinc-500 font-mono py-6 border border-dashed border-zinc-800 rounded-2xl text-center">
                No drafts staged. All agent drafts remain unsigned pending clinician review.
              </p>
            } @else {
              @for (draft of drafts(); track draft.draftId) {
                <article class="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-2">
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <span class="text-xs font-mono font-bold text-zinc-100">{{ draft.resourceType }} • {{ draft.draftId }}</span>
                    <span class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold uppercase bg-amber-950 text-amber-300 border border-amber-700">
                      DRAFT — Provider Signature Required
                    </span>
                  </div>
                  <div class="text-[11px] text-zinc-400 font-mono tabular-nums">
                    encounter: {{ draft.encounterId }} • {{ draft.createdAtUtc }}
                  </div>
                  <pre class="text-[11px] text-zinc-300 font-mono bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 overflow-x-auto max-h-40">{{ draft.content | json }}</pre>
                </article>
              }
            }
          </div>
        </div>
      </section>
    </div>
  `
})
export class WebMcpAuditDrawerComponent {
  private readonly bridge = inject(WebMcpClinicalBridgeService);

  readonly close = output<void>();
  readonly dispositionFilters: readonly ('all' | ProviderDisposition)[] = ['all', 'accepted', 'modified', 'dismissed'];
  readonly activeDisposition = signal<'all' | ProviderDisposition>('all');

  readonly auditEntries = computed(() => [...this.bridge.cdsAuditLog()].reverse());
  readonly drafts = computed(() => [...this.bridge.stagedDrafts()].reverse());

  readonly filteredAuditEntries = computed(() => {
    const filter = this.activeDisposition();
    const list = this.auditEntries();
    return filter === 'all' ? list : list.filter(item => item.providerDisposition === filter);
  });
}
