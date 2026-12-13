// SPDX-License-Identifier: Apache-2.0
import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  NgZone,
  OnDestroy,
  AfterViewInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { PatientStateService } from '../../services/patient-state.service';
import { ThemeService } from '../../services/theme.service';
import type { GullWasmViewer } from '../../wasm/gull-render-rs/gull_render_rs';

const REGION_DISPLAY_NAMES: Record<string, string> = {
  head: 'Head & Cranial Vault',
  spine_cervical: 'Cervical Spine (C1-C7)',
  chest: 'Chest & Thoracic Cavity',
  spine_thoracic: 'Thoracic Spine (T1-T12)',
  abdomen: 'Abdomen & Digestive Tract',
  spine_lumbar: 'Lumbar Spine (L1-L5)',
  pelvis: 'Pelvis & Hip Girdle',
  shoulder_left: 'Left Shoulder & Rotator Cuff',
  shoulder_right: 'Right Shoulder & Rotator Cuff',
  hand_left: 'Left Hand & Wrist',
  hand_right: 'Right Hand & Wrist',
  leg_left: 'Left Knee & Leg',
  leg_right: 'Right Knee & Leg',
  foot_left: 'Left Foot & Ankle',
  foot_right: 'Right Foot & Ankle',
};

@Component({
  selector: 'app-gull-wasm-body-viewer',
  standalone: true,
  host: {
    'ngSkipHydration': 'true'
  },
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #container class="relative flex-1 w-full h-full min-h-[460px] overflow-hidden select-none touch-none bg-[#F4F2EE] dark:bg-[#111215]">
      <canvas
        #wasmCanvas
        class="block w-full h-full touch-none outline-none cursor-grab active:cursor-grabbing"
        aria-label="3D Anatomical Mannequin Canvas">
      </canvas>

      @if (isLoading()) {
        <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none bg-[#F4F2EE]/80 dark:bg-[#111215]/80">
          <div class="w-6 h-6 rounded-full border-2 border-zinc-300 dark:border-zinc-700 border-t-teal-600 animate-spin"></div>
          <span class="text-[10px] font-mono uppercase tracking-widest text-zinc-500 dark:text-zinc-400">Initializing Rust wgpu Engine...</span>
        </div>
      }

      @if (backendLabel()) {
        <div class="absolute bottom-2 left-2.5 pointer-events-none text-[9.5px] font-mono tracking-wide text-zinc-500/75 dark:text-zinc-400/70">
          Rust {{ backendLabel() }}
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; flex: 1 1 0%; width: 100%; height: 100%; min-height: 460px; }
  `]
})
export class GullWasmBodyViewerComponent implements AfterViewInit, OnDestroy {
  readonly state = inject(PatientStateService);
  private readonly themeService = inject(ThemeService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);

  readonly anatomyViewMode = input<string>('skin');
  readonly partSelected = output<{ id: string; name: string }>();
  readonly engineFallback = output<string>();

  private readonly containerRef = viewChild<ElementRef<HTMLDivElement>>('container');
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('wasmCanvas');

  readonly isLoading = signal<boolean>(true);
  readonly backendLabel = signal<string>('');
  readonly isAutoSpinning = signal<boolean>(false);
  readonly isHighContrastVision = signal<boolean>(false);
  readonly isReducedMotion = signal<boolean>(false);
  readonly biomarkerHeatmapMode = signal<boolean>(false);
  readonly slicePlaneMode = signal<'none' | 'axial' | 'coronal' | 'sagittal'>('none');
  readonly slicePlaneDepth = signal<number>(0);
  readonly slicePlaneInverted = signal<boolean>(false);

  readonly slicePlaneDepthLabel = computed(() => {
    const mode = this.slicePlaneMode();
    if (mode === 'none') return 'Full 3D';
    const d = this.slicePlaneDepth();
    const sign = d > 0 ? '+' : '';
    return `${mode.toUpperCase()} (${sign}${d}mm)`;
  });

  private viewer: GullWasmViewer | null = null;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private destroyed = false;
  private lastFrameTs = 0;

  // Pointer & pinch tracking (16px touch slop so taps on Pixel never get swallowed as drags)
  private activePointers = new Map<number, { x: number; y: number }>();
  private primaryPointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private dragged = false;
  private lastPinchDist = 0;

  private static wasmModulePromise: Promise<typeof import('../../wasm/gull-render-rs/gull_render_rs')> | null = null;
  private static glbBytesPromise: Promise<Uint8Array> | null = null;

  constructor() {
    effect(() => {
      const mode = this.biomarkerHeatmapMode() ? 'heatmap' : (this.state.anatomyViewMode() || this.anatomyViewMode());
      this.viewer?.set_mode(mode);
    });

    effect(() => {
      const partId = this.state.selectedPartId();
      this.viewer?.set_selected_part(partId ?? undefined);
    });

    effect(() => {
      const active = this.themeService.activeTheme();
      const current = this.themeService.currentTheme();
      const isDark = active === 'dark' || current === 'dark' || current === 'spark';
      this.viewer?.set_theme(isDark);
    });

    effect(() => {
      this.viewer?.set_high_contrast(this.isHighContrastVision());
    });

    effect(() => {
      this.viewer?.set_auto_spin(this.isAutoSpinning());
    });

    effect(() => {
      this.viewer?.set_reduced_motion(this.isReducedMotion());
    });

    effect(() => {
      this.viewer?.set_slice_plane(
        this.slicePlaneMode(),
        this.slicePlaneDepth(),
        this.slicePlaneInverted()
      );
    });
  }

  async ngAfterViewInit(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      this.isLoading.set(false);
      return;
    }

    const canvas = this.canvasRef()?.nativeElement;
    const container = this.containerRef()?.nativeElement;
    if (!canvas || !container) return;

    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.isReducedMotion.set(true);
    }

    try {
      const [wasmMod, glbBytes] = await Promise.all([
        this.loadWasmRuntime(),
        this.loadGlbBytes(),
      ]);
      if (this.destroyed) return;

      this.syncCanvasSize();

      const active = this.themeService.activeTheme();
      const current = this.themeService.currentTheme();
      const isDark = active === 'dark' || current === 'dark' || current === 'spark';

      const viewer = await wasmMod.GullWasmViewer.create(canvas, glbBytes, isDark);
      if (this.destroyed) {
        viewer.free();
        return;
      }

      this.viewer = viewer;
      this.backendLabel.set(viewer.backend_name());

      // Sync initial state into Rust uniforms
      viewer.set_mode(this.biomarkerHeatmapMode() ? 'heatmap' : (this.state.anatomyViewMode() || this.anatomyViewMode()));
      viewer.set_selected_part(this.state.selectedPartId() ?? undefined);
      viewer.set_high_contrast(this.isHighContrastVision());
      viewer.set_auto_spin(this.isAutoSpinning());
      viewer.set_reduced_motion(this.isReducedMotion());
      viewer.set_slice_plane(this.slicePlaneMode(), this.slicePlaneDepth(), this.slicePlaneInverted());

      this.bindInteractions(canvas);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
        this.resizeObserver.observe(container);
      }
      window.addEventListener('resize', this.onWindowResize);

      // Render first frame immediately so screenshot / paint is ready without waiting
      viewer.render_frame(0.016);
      this.isLoading.set(false);

      this.ngZone.runOutsideAngular(() => {
        this.lastFrameTs = performance.now();
        const tick = (now: number) => {
          if (this.destroyed || !this.viewer) return;
          const dt = Math.min(0.1, Math.max(0.0, (now - this.lastFrameTs) / 1000));
          this.lastFrameTs = now;
          try {
            this.viewer.render_frame(dt);
          } catch {
            // Transient surface loss is recovered on next frame
          }
          this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
      });
    } catch (err: unknown) {
      this.isLoading.set(false);
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[GullWasmBodyViewer] Rust wgpu initialization failed, falling back:', msg);
      this.engineFallback.emit(msg);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (isPlatformBrowser(this.platformId)) {
      window.removeEventListener('resize', this.onWindowResize);
      const canvas = this.canvasRef()?.nativeElement;
      if (canvas) {
        canvas.removeEventListener('pointerdown', this.onPointerDown);
        canvas.removeEventListener('pointermove', this.onPointerMove);
        canvas.removeEventListener('pointerup', this.onPointerUp);
        canvas.removeEventListener('pointercancel', this.onPointerCancel);
        canvas.removeEventListener('wheel', this.onWheel);
      }
    }
    if (this.viewer) {
      try {
        this.viewer.free();
      } catch {
        // Already freed
      }
      this.viewer = null;
    }
  }

  setCameraPreset(preset: string): void {
    this.viewer?.set_camera_preset(preset);
  }

  resetCameraView(): void {
    this.viewer?.reset_camera();
  }

  toggleAutoSpin(): void {
    this.isAutoSpinning.update(v => !v);
  }

  toggleBiomarkerHeatmap(): void {
    this.biomarkerHeatmapMode.update(v => !v);
  }

  setSlicePlaneMode(mode: 'none' | 'axial' | 'coronal' | 'sagittal'): void {
    this.slicePlaneMode.set(mode);
  }

  setSlicePlaneDepth(depth: number): void {
    this.slicePlaneDepth.set(depth);
  }

  toggleSlicePlaneInversion(): void {
    this.slicePlaneInverted.update(v => !v);
  }

  private loadWasmRuntime(): Promise<typeof import('../../wasm/gull-render-rs/gull_render_rs')> {
    if (!GullWasmBodyViewerComponent.wasmModulePromise) {
      GullWasmBodyViewerComponent.wasmModulePromise = import('../../wasm/gull-render-rs/gull_render_rs')
        .then(async mod => {
          await mod.default({
            module_or_path: '/wasm/gull-render-rs/gull_render_rs_bg.wasm'
          });
          return mod;
        })
        .catch(err => {
          GullWasmBodyViewerComponent.wasmModulePromise = null;
          throw err;
        });
    }
    return GullWasmBodyViewerComponent.wasmModulePromise;
  }

  private loadGlbBytes(): Promise<Uint8Array> {
    if (!GullWasmBodyViewerComponent.glbBytesPromise) {
      GullWasmBodyViewerComponent.glbBytesPromise = fetch('/models/human_anatomy_cc0.glb')
        .then(res => {
          if (!res.ok) throw new Error(`Failed to fetch human_anatomy_cc0.glb (HTTP ${res.status})`);
          return res.arrayBuffer();
        })
        .then(buf => new Uint8Array(buf))
        .catch(err => {
          GullWasmBodyViewerComponent.glbBytesPromise = null;
          throw err;
        });
    }
    return GullWasmBodyViewerComponent.glbBytesPromise;
  }

  private onWindowResize = () => {
    this.syncCanvasSize();
  };

  private syncCanvasSize(): void {
    const container = this.containerRef()?.nativeElement;
    const canvas = this.canvasRef()?.nativeElement;
    if (!container || !canvas) return;
    // Guard against hidden mobile tab (0x0 container)
    if (container.offsetParent === null && container.clientWidth === 0 && container.clientHeight === 0) {
      return;
    }
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    this.viewer?.resize(pw, ph);
  }

  private bindInteractions(canvas: HTMLCanvasElement): void {
    this.ngZone.runOutsideAngular(() => {
      canvas.addEventListener('pointerdown', this.onPointerDown);
      canvas.addEventListener('pointermove', this.onPointerMove);
      canvas.addEventListener('pointerup', this.onPointerUp);
      canvas.addEventListener('pointercancel', this.onPointerCancel);
      canvas.addEventListener('wheel', this.onWheel, { passive: false });
    });
  }

  private onPointerDown = (e: PointerEvent) => {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 1) {
      this.primaryPointerId = e.pointerId;
      this.downX = e.clientX;
      this.downY = e.clientY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.dragged = false;
    } else if (this.activePointers.size === 2) {
      this.dragged = true;
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.activePointers.has(e.pointerId)) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist > 0) {
        this.viewer?.zoom((this.lastPinchDist - dist) * 2.5);
      }
      this.lastPinchDist = dist;
      return;
    }

    if (e.pointerId === this.primaryPointerId) {
      const totalDist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
      const slop = e.pointerType === 'touch' ? 16 : 6;
      if (totalDist > slop) {
        this.dragged = true;
      }
      if (this.dragged) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.viewer?.orbit(dx, dy);
      }
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const wasPrimary = e.pointerId === this.primaryPointerId;
    const wasTap = wasPrimary && !this.dragged && this.activePointers.size <= 1;
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }
    if (wasPrimary) {
      this.primaryPointerId = null;
    }

    if (wasTap && this.viewer) {
      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      const hitPartId = this.viewer.pick(ndcX, ndcY);
      if (hitPartId) {
        const displayName = REGION_DISPLAY_NAMES[hitPartId] ?? hitPartId;
        this.ngZone.run(() => {
          this.partSelected.emit({ id: hitPartId, name: displayName });
        });
      }
    }
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (e.pointerId === this.primaryPointerId) {
      this.primaryPointerId = null;
    }
    this.lastPinchDist = 0;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.viewer?.zoom(e.deltaY);
  };
}
