import { Component, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AndroscogginForagingPhytoncideComponent } from '../androscoggin-foraging-phytoncide.component';
import { GrowThyselfLegacyVaultComponent } from '../grow-thyself-legacy-vault.component';
import { TribalHealthSovereigntyCardComponent } from '../shared/tribal-health-sovereignty-card.component';
import { IhsHealthItBridgeCardComponent } from '../shared/ihs-health-it-bridge-card.component';
import { GaapTribalStewardshipCardComponent } from '../shared/gaap-tribal-stewardship-card.component';
import { CompassionateNutritionCardComponent } from '../shared/compassionate-nutrition-card.component';
import { CaregiverAdvocacyCardComponent } from '../caregiver-advocacy-card.component';
import { AgronomicSoilProcurementCardComponent } from '../shared/agronomic-soil-procurement-card.component';
import { BioregionalClimateFlourishingCardComponent } from '../shared/bioregional-climate-flourishing-card.component';
import { WatershedExposomeLineageCardComponent } from '../shared/watershed-exposome-lineage-card.component';

@Component({
  selector: 'app-seven-generations-stewardship-lens-tab',
  standalone: true,
  imports: [
    CommonModule,
    AndroscogginForagingPhytoncideComponent,
    GrowThyselfLegacyVaultComponent,
    TribalHealthSovereigntyCardComponent,
    IhsHealthItBridgeCardComponent,
    GaapTribalStewardshipCardComponent,
    CompassionateNutritionCardComponent,
    CaregiverAdvocacyCardComponent,
    AgronomicSoilProcurementCardComponent,
    BioregionalClimateFlourishingCardComponent,
    WatershedExposomeLineageCardComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="w-full space-y-6">
      <div class="p-6 rounded-2xl bg-gradient-to-r from-zinc-900 via-zinc-900/90 to-emerald-950/40 border border-emerald-500/30 shadow-xl">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-2xl">🌲</span>
            <div>
              <h3 class="text-lg font-bold text-zinc-100">Seven Generations Environmental &amp; Sovereign Legacy Stewardship</h3>
              <p class="text-xs text-zinc-400">Multi-generational epigenetic lineage protection, Grow Thyself purpose reflection, and posthumous open-science data directives.</p>
            </div>
          </div>
          <span class="px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            Lineage Target: 7+ Generations
          </span>
        </div>
      </div>

      <!-- Real-World Watershed Exposomics, Dual Gametes & Decision Curve Analysis (DCA) -->
      <app-watershed-exposome-lineage-card></app-watershed-exposome-lineage-card>

      <!-- Tribal Health Sovereignty, CARE Principles & Indigenous Herbal Codex -->
      <app-tribal-health-sovereignty-card></app-tribal-health-sovereignty-card>

      <!-- IHS / P.L. 93-638 / UIO Health IT Interoperability Bridge (PATH EHR, RPMS, Offline CHR & PRC) -->
      <app-ihs-health-it-bridge-card></app-ihs-health-it-bridge-card>

      <!-- US GAAP FASB ASC 958 Financial Revenue Allocation & Tribal Stewardship -->
      <app-gaap-tribal-stewardship-card></app-gaap-tribal-stewardship-card>

      <!-- Compassionate Nutrition & Cultural Foodways -->
      <app-compassionate-nutrition-card></app-compassionate-nutrition-card>

      <!-- Agronomic Soil Science, Seed Procurement & Grocery Stocking Engine -->
      <app-agronomic-soil-procurement-card></app-agronomic-soil-procurement-card>

      <!-- Bioregional Planetary Health, Climate Resilience & 100-Mile Foodshed Studio -->
      <app-bioregional-climate-flourishing-card></app-bioregional-climate-flourishing-card>

      <!-- Grow Thyself Lifelong Vitality & Legacy Vault Component -->
      <app-grow-thyself-legacy-vault></app-grow-thyself-legacy-vault>

      <!-- Family Caregiver Shadow Portal & Respite Shield -->
      <app-caregiver-advocacy-card></app-caregiver-advocacy-card>

      <!-- Androscoggin Wild Foraging & Forest Bathing Phytoncide Telemetry -->
      <app-androscoggin-foraging-phytoncide></app-androscoggin-foraging-phytoncide>
    </div>
  `
})
export class SevenGenerationsStewardshipLensTabComponent {}
