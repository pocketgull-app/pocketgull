import { Component, ChangeDetectionStrategy, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PatientStateService } from '../services/patient-state.service';
import { BioHapticFeedbackService } from '../services/hardware/bio-haptic-feedback.service';
import { ConformalReadmissionCardComponent } from './conformal-readmission-card.component';
import { shouldToggleMappedCardFlip, clearMappedCardFlipGuardOnBodyClick } from '../utils/card-flip-guard';

@Component({
  selector: 'app-vagal-biofeedback-dock',
  standalone: true,
  imports: [CommonModule, ConformalReadmissionCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative w-full mb-8 p-6 sm:p-8 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl text-zinc-900 dark:text-zinc-100 rounded-3xl border border-zinc-200/80 dark:border-zinc-800 shadow-xl font-mono overflow-hidden">
      
      <!-- Subtle Ambient Glow -->
      <div class="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-teal-500/10 blur-3xl pointer-events-none"></div>

      <!-- Conformal Prediction & Pareto Trade-Off Card -->
      <app-conformal-readmission-card class="mb-6 block" />

      <!-- Top Header & Status Telemetry Bar -->
      <div class="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5 mb-6 font-mono">
        <div class="flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/30 flex items-center justify-center text-2xl shrink-0 shadow-xs">
            🔦
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-mono font-extrabold uppercase tracking-widest text-teal-600 dark:text-teal-400">Sentinel Telemetry Dock</span>
              <span class="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 font-bold tracking-wider uppercase border border-blue-500/30">
                Sentinel 🔦 Dispatch
              </span>
              <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 uppercase">
                Real-Time Checkin Dock
              </span>
            </div>
            <h3 class="text-base sm:text-lg font-black uppercase tracking-tight text-zinc-900 dark:text-zinc-100 mt-1">
              Vagal Resonance &amp; Biofeedback Quick-Dock
            </h3>
            <p class="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 font-sans leading-relaxed">
              Log instant vagal tone check-ins, HRV micro-session completions, and clinical notes directly to patient state.
            </p>
          </div>
        </div>

        <div class="text-right text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 font-mono shrink-0">
          <span>Logged Sessions Today: <strong class="text-teal-600 dark:text-teal-400 font-black">{{ sessionCount() }}</strong></span>
        </div>
      </div>

      <!-- Quick Action Biofeedback Dock Buttons with 3D Double-Click Flip State Machines -->
      <div class="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        
        <!-- Action 1: 5-Min Vagal Breathing Card -->
        @let isBreathingFlipped = isCardFlipped('breathing');
        <div (click)="onCardBodyClick('breathing', $event)"
             (dblclick)="toggleCardFlip('breathing', $event)"
             class="relative perspective-1000 group cursor-pointer h-60"
             title="Double-click to flip over for Polyvagal Rationale & Autonomic Science">
          
          <div [class.rotate-y-180]="isBreathingFlipped"
               class="relative w-full h-full transition-transform duration-500 transform-style-3d">

            <!-- FRONT FACE -->
            <div class="p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-900 dark:text-zinc-100 shadow-sm flex flex-col justify-between h-full w-full absolute inset-0 backface-hidden">
              <div>
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2 text-xs font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight font-mono">
                    <span class="text-lg">🫁</span>
                    <span>5-Min Resonant Breathing</span>
                  </div>
                  <button type="button"
                          (click)="toggleCardFlip('breathing', $event)"
                          (dblclick)="$event.stopPropagation()"
                          class="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 cursor-pointer transition">
                    dblclick 🔄
                  </button>
                </div>
                <p class="text-xs text-zinc-600 dark:text-zinc-400 font-sans leading-relaxed mt-2">
                  6.0 BPM pace (Inhale 5s, Exhale 5s) to boost RMSSD HRV and activate baroreflex sensitivity.
                </p>
              </div>
              <button type="button" (click)="logBreathingSession(); $event.stopPropagation()" (dblclick)="$event.stopPropagation()"
                class="w-full py-2.5 px-4 rounded-xl border border-teal-500/40 bg-teal-500/15 text-teal-800 dark:text-teal-200 hover:bg-teal-500/25 font-mono text-xs font-black uppercase transition cursor-pointer shadow-xs">
                ✓ Log 5-Min Session
              </button>
            </div>

            <!-- BACK FACE -->
            <div class="p-5 rounded-2xl border border-indigo-700/60 bg-indigo-950 text-white shadow-xl flex flex-col justify-between h-full w-full absolute inset-0 rotate-y-180 backface-hidden font-sans text-xs">
              <div>
                <div class="flex items-center justify-between border-b border-indigo-800 pb-1.5 mb-2 font-mono text-xs">
                  <span class="text-indigo-300 font-bold uppercase flex items-center gap-1">
                    <span>🧬</span> Baroreflex Mechanism
                  </span>
                  <button type="button"
                          (click)="toggleCardFlip('breathing', $event)"
                          (dblclick)="$event.stopPropagation()"
                          class="text-indigo-400 hover:text-indigo-200 text-[10px] cursor-pointer">
                    dblclick flip
                  </button>
                </div>
                <p class="text-[11px] text-indigo-100 leading-snug">
                  Breathing at 0.1 Hz synchronizes heart rate variability with respiratory sinus arrhythmia (RSA), signaling safety to the nucleus tractus solitarius (NTS) in the brainstem.
                </p>
              </div>
              <div class="pt-1.5 border-t border-indigo-900 font-mono text-[9px] text-indigo-300 flex justify-between">
                <span>Ventral Vagal Tone Active</span>
                <button type="button"
                        (click)="toggleCardFlip('breathing', $event)"
                        (dblclick)="$event.stopPropagation()"
                        class="hover:underline cursor-pointer">
                  Double-click to return
                </button>
              </div>
            </div>

          </div>
        </div>

        <!-- Action 2: HRV Coherence Micro-Checkin Card -->
        @let isHrvFlipped = isCardFlipped('hrv');
        <div (click)="onCardBodyClick('hrv', $event)"
             (dblclick)="toggleCardFlip('hrv', $event)"
             class="relative perspective-1000 group cursor-pointer h-60"
             title="Double-click to flip over for HRV Coherence Rationale">
          
          <div [class.rotate-y-180]="isHrvFlipped"
               class="relative w-full h-full transition-transform duration-500 transform-style-3d">

            <!-- FRONT FACE -->
            <div class="p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-900 dark:text-zinc-100 shadow-sm flex flex-col justify-between h-full w-full absolute inset-0 backface-hidden">
              <div>
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2 text-xs font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight font-mono">
                    <span class="text-lg">💓</span>
                    <span>HRV Coherence Check-in</span>
                  </div>
                  <button type="button"
                          (click)="toggleCardFlip('hrv', $event)"
                          (dblclick)="$event.stopPropagation()"
                          class="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 cursor-pointer transition">
                    dblclick 🔄
                  </button>
                </div>
                <p class="text-xs text-zinc-600 dark:text-zinc-400 font-sans leading-relaxed mt-2">
                  Record instantaneous high HRV coherence status post-AVS or meditation exercise.
                </p>
              </div>
              <button type="button" (click)="logHrvCoherence(); $event.stopPropagation()" (dblclick)="$event.stopPropagation()"
                class="w-full py-2.5 px-4 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/25 font-mono text-xs font-black uppercase transition cursor-pointer shadow-xs">
                ✓ Record High Coherence
              </button>
            </div>

            <!-- BACK FACE -->
            <div class="p-5 rounded-2xl border border-emerald-700/60 bg-emerald-950 text-white shadow-xl flex flex-col justify-between h-full w-full absolute inset-0 rotate-y-180 backface-hidden font-sans text-xs">
              <div>
                <div class="flex items-center justify-between border-b border-emerald-800 pb-1.5 mb-2 font-mono text-xs">
                  <span class="text-emerald-300 font-bold uppercase flex items-center gap-1">
                    <span>💚</span> Sympathovagal Balance
                  </span>
                  <button type="button"
                          (click)="toggleCardFlip('hrv', $event)"
                          (dblclick)="$event.stopPropagation()"
                          class="text-emerald-400 hover:text-emerald-200 text-[10px] cursor-pointer">
                    dblclick flip
                  </button>
                </div>
                <p class="text-[11px] text-emerald-100 leading-snug">
                  High coherence indicates optimal parasympathetic vagal dominance over sympathetic fight-or-flight drivers, promoting cellular repair.
                </p>
              </div>
              <div class="pt-1.5 border-t border-emerald-900 font-mono text-[9px] text-emerald-300 flex justify-between">
                <span>Parasympathetic Dominance</span>
                <button type="button"
                        (click)="toggleCardFlip('hrv', $event)"
                        (dblclick)="$event.stopPropagation()"
                        class="hover:underline cursor-pointer">
                  Double-click to return
                </button>
              </div>
            </div>

          </div>
        </div>

        <!-- Action 3: TCM Shen & Vata Calming Card -->
        @let isTeaFlipped = isCardFlipped('tea');
        <div (click)="onCardBodyClick('tea', $event)"
             (dblclick)="toggleCardFlip('tea', $event)"
             class="relative perspective-1000 group cursor-pointer h-60"
             title="Double-click to flip over for Energetic & Botanical Rationale">
          
          <div [class.rotate-y-180]="isTeaFlipped"
               class="relative w-full h-full transition-transform duration-500 transform-style-3d">

            <!-- FRONT FACE -->
            <div class="p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-900 dark:text-zinc-100 shadow-sm flex flex-col justify-between h-full w-full absolute inset-0 backface-hidden">
              <div>
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2 text-xs font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight font-mono">
                    <span class="text-lg">☯️</span>
                    <span>Shen &amp; Vata Calming Tea</span>
                  </div>
                  <button type="button"
                          (click)="toggleCardFlip('tea', $event)"
                          (dblclick)="$event.stopPropagation()"
                          class="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 cursor-pointer transition">
                    dblclick 🔄
                  </button>
                </div>
                <p class="text-xs text-zinc-600 dark:text-zinc-400 font-sans leading-relaxed mt-2">
                  Confirm ingestion of warm ginger jujube tea to soothe Stomach Vata and kindle Agni.
                </p>
              </div>
              <button type="button" (click)="logElixirTea(); $event.stopPropagation()" (dblclick)="$event.stopPropagation()"
                class="w-full py-2.5 px-4 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/25 font-mono text-xs font-black uppercase transition cursor-pointer shadow-xs">
                ✓ Confirm Elixir Ingestion
              </button>
            </div>

            <!-- BACK FACE -->
            <div class="p-5 rounded-2xl border border-amber-700/60 bg-amber-950 text-white shadow-xl flex flex-col justify-between h-full w-full absolute inset-0 rotate-y-180 backface-hidden font-sans text-xs">
              <div>
                <div class="flex items-center justify-between border-b border-amber-800 pb-1.5 mb-2 font-mono text-xs">
                  <span class="text-amber-300 font-bold uppercase flex items-center gap-1">
                    <span>🍵</span> Energetic Botanical Rationale
                  </span>
                  <button type="button"
                          (click)="toggleCardFlip('tea', $event)"
                          (dblclick)="$event.stopPropagation()"
                          class="text-amber-400 hover:text-amber-200 text-[10px] cursor-pointer">
                    dblclick flip
                  </button>
                </div>
                <p class="text-[11px] text-amber-100 leading-snug">
                  Warm ginger &amp; jujube date decoction grounds unrooted Heart Shen, pacifies cold digestive Vata, and kindles metabolic Agni.
                </p>
              </div>
              <div class="pt-1.5 border-t border-amber-900 font-mono text-[9px] text-amber-300 flex justify-between">
                <span>Shen &amp; Agni Grounding</span>
                <button type="button"
                        (click)="toggleCardFlip('tea', $event)"
                        (dblclick)="$event.stopPropagation()"
                        class="hover:underline cursor-pointer">
                  Double-click to return
                </button>
              </div>
            </div>

          </div>
        </div>

      </div>

      <!-- Quick Text Note Publisher Input -->
      <div class="relative z-10 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-900 dark:text-zinc-100 shadow-sm font-mono">
        <h4 class="text-xs font-black uppercase tracking-widest text-teal-600 dark:text-teal-400 mb-3 flex items-center gap-1.5">
          <span>✍️</span> Log Micro-Observation to Patient Chart
        </h4>
        <div class="flex flex-col sm:flex-row gap-3">
          <input #noteInput type="text" placeholder="Enter clinical observation, symptom resolution, or biofeedback note..."
            class="flex-1 py-3 px-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-teal-500/50 font-sans">
          <button (click)="publishClinicalNote(noteInput.value); noteInput.value=''"
            class="px-5 py-3 rounded-xl border border-teal-500/40 bg-teal-600 hover:bg-teal-500 text-white font-mono text-xs font-black uppercase transition cursor-pointer shadow-sm shrink-0">
            Publish Note 📌
          </button>
        </div>
      </div>

    </div>
  `
})
export class VagalBiofeedbackDockComponent {
  patientState = inject(PatientStateService);
  bioHaptic = inject(BioHapticFeedbackService);
  sessionCount = signal<number>(2);

  readonly flippedCards = signal<Set<string>>(new Set());

  private lastFlipTimeMap = new Map<string, number>();
  private flipGuardMap = new Map<string, number>();

  onCardBodyClick(id: string, event: MouseEvent) {
    clearMappedCardFlipGuardOnBodyClick(id, this.flipGuardMap, event);
  }

  toggleCardFlip(id: string, event?: Event) {
    if (!this.lastFlipTimeMap) this.lastFlipTimeMap = new Map();
    if (!this.flipGuardMap) this.flipGuardMap = new Map();
    if (!shouldToggleMappedCardFlip(id, this.lastFlipTimeMap, this.flipGuardMap, event)) return;
    const current = new Set(this.flippedCards());
    if (current.has(id)) current.delete(id);
    else current.add(id);
    this.flippedCards.set(current);
  }

  isCardFlipped(id: string): boolean {
    return this.flippedCards().has(id);
  }

  logBreathingSession() {
    this.sessionCount.update(c => c + 1);
    this.bioHaptic.playSolfeggioTone(528, 2500);
    this.bioHaptic.triggerHapticPulse('exhale');
    this.patientState.addClinicalNote({
      id: `vagal-session-${Date.now()}`,
      text: '🫁 Completed 5-Min 0.1 Hz Resonant Vagal Breathing micro-session. HRV coherence boosted with 528Hz Solfeggio bio-haptic feedback.',
      sourceLens: 'Functional Protocols',
      date: new Date().toISOString().split('T')[0].replace(/-/g, '.')
    });
    alert('🫁 Vagal Breathing Session Logged! 528Hz Solfeggio & Web Haptic Feedback Engaged.');
  }

  logHrvCoherence() {
    this.sessionCount.update(c => c + 1);
    this.bioHaptic.playSolfeggioTone(432, 2000);
    this.bioHaptic.triggerDualPulse();
    this.patientState.addClinicalNote({
      id: `hrv-checkin-${Date.now()}`,
      text: '💓 Recorded High HRV Coherence check-in (RMSSD > 65 ms). 432Hz Harmonic Solfeggio active.',
      sourceLens: 'Functional Protocols',
      date: new Date().toISOString().split('T')[0].replace(/-/g, '.')
    });
    alert('💓 High HRV Coherence Logged with 432Hz Harmonic Entrainment!');
  }

  logElixirTea() {
    this.sessionCount.update(c => c + 1);
    this.patientState.addClinicalNote({
      id: `tea-checkin-${Date.now()}`,
      text: '☯️ Confirmed Warm Ginger Jujube Tea ingestion. Stomach Vata pacified & Agni supported.',
      sourceLens: 'Nutrition',
      date: new Date().toISOString().split('T')[0].replace(/-/g, '.')
    });
    alert('🍵 Elixir Ingestion Logged!');
  }

  publishClinicalNote(text: string) {
    if (!text || text.trim().length === 0) return;
    this.patientState.addClinicalNote({
      id: `user-note-${Date.now()}`,
      text: text.trim(),
      sourceLens: 'General Overview',
      date: new Date().toISOString().split('T')[0].replace(/-/g, '.')
    });
    alert('📌 Micro-Observation Logged to Patient Chart!');
  }
}
