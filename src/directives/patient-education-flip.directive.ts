import {
  Directive,
  ElementRef,
  Input,
  Output,
  EventEmitter,
  HostListener,
  Renderer2,
  inject,
  signal
} from '@angular/core';
import { DoubleFlipStateMachineService } from '../services/double-flip-state-machine.service';
import { BioHapticFeedbackService } from '../services/hardware/bio-haptic-feedback.service';
import { shouldToggleCardFlip, clearCardFlipGuardOnBodyClick } from '../utils/card-flip-guard';

export interface IPatientEducationFlipData {
  title: string;
  gradeLevel?: string;
  diagnosis: string;
  analogy?: string;
  socraticInquiry?: string;
  spanishTranslation?: string;
  homeCareSteps?: string[];
}

@Directive({
  selector: '[appPatientEducationFlip]',
  standalone: true
})
export class PatientEducationFlipDirective {
  private readonly el = inject(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly stateMachine = inject(DoubleFlipStateMachineService);
  private readonly haptics = inject(BioHapticFeedbackService);

  private readonly fallbackId = 'gen_flip_' + Math.random().toString(36).substring(2, 9);
  private lastFlipTime = 0;
  private flipGuardUntil = 0;
  private backFaceEl: HTMLElement | null = null;
  private hiddenFrontNodes: Array<{ node: HTMLElement; prevDisplay: string }> = [];

  @Input('appPatientEducationFlip') educationData: IPatientEducationFlipData | string | null = null;
  @Input() flipElementId = '';
  @Output() cardFlipped = new EventEmitter<boolean>();

  readonly isFlipped = signal<boolean>(false);

  constructor() {
    // Add base 3D perspective styles to host element
    this.renderer.setStyle(this.el.nativeElement, 'perspective', '1000px');
    this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.4s ease-in-out');
  }

  @HostListener('click', ['$event'])
  onHostClick(event: MouseEvent): void {
    clearCardFlipGuardOnBodyClick(v => { this.flipGuardUntil = v; }, event);
  }

  @HostListener('dblclick', ['$event'])
  onDblClick(event: MouseEvent): void {
    if (!shouldToggleCardFlip(
      () => this.lastFlipTime,
      v => { this.lastFlipTime = v; },
      () => this.flipGuardUntil,
      v => { this.flipGuardUntil = v; },
      event,
      0
    )) {
      return;
    }

    const targetId = this.flipElementId || this.el.nativeElement?.id || this.fallbackId;

    // 1. Native DOM dblclick already verified 2 physical clicks — confirm immediately
    const result = this.stateMachine.confirmDoubleClick(targetId);

    if (result === 'CONFIRMED_ACTION') {
      // 2. Trigger Double-Flip Bistable State Machine
      this.stateMachine.triggerDoubleFlip();

      // 3. Tactile Dual-Pulse Haptic Feedback
      this.haptics.triggerDualPulse(25, 40, 25);

      // 4. Apply Flip State & Back-Face Overlay
      this.applyFlipState(!this.isFlipped());
    }
  }

  /**
   * Programmatically trigger flip state
   */
  toggleFlip(): void {
    this.applyFlipState(!this.isFlipped());
  }

  private applyFlipState(newState: boolean): void {
    this.isFlipped.set(newState);

    if (newState) {
      this.renderer.addClass(this.el.nativeElement, 'patient-lens-flipped');
      this.renderer.setStyle(this.el.nativeElement, 'transform', 'rotateY(180deg)');
      this.mountBackFaceIfConfigured();
    } else {
      this.unmountBackFace();
      this.renderer.removeClass(this.el.nativeElement, 'patient-lens-flipped');
      this.renderer.setStyle(this.el.nativeElement, 'transform', 'rotateY(0deg)');
    }

    this.cardFlipped.emit(newState);
  }

  private resolveNormalizedData(): IPatientEducationFlipData | null {
    if (!this.educationData) return null;
    if (typeof this.educationData === 'string') {
      const trimmed = this.educationData.trim();
      if (!trimmed) return null;
      return {
        title: 'Patient Education Lens',
        gradeLevel: 'Grade 6.0',
        diagnosis: trimmed
      };
    }
    return this.educationData;
  }

  private mountBackFaceIfConfigured(): void {
    const data = this.resolveNormalizedData();
    const host = this.el.nativeElement as HTMLElement;
    const doc = host?.ownerDocument;
    if (!data || !doc || typeof doc.createElement !== 'function' || !Array.isArray(host.children) && !host.children) {
      return;
    }

    this.unmountBackFace();

    const children = Array.from(host.children || []) as HTMLElement[];
    this.hiddenFrontNodes = [];
    for (const child of children) {
      const prevDisplay = child.style?.display || '';
      this.hiddenFrontNodes.push({ node: child, prevDisplay });
      this.renderer.setStyle(child, 'display', 'none');
    }

    const panel = doc.createElement('div');
    panel.setAttribute('data-testid', 'patient-edu-backface');
    panel.setAttribute(
      'class',
      'p-3 rounded-lg bg-emerald-950 text-white border border-emerald-500/40 font-sans text-xs space-y-2'
    );
    // Counter-rotate 180deg so text reads upright when host is rotated 180deg (180 + 180 = 360deg)
    this.renderer.setStyle(panel, 'transform', 'rotateY(180deg)');

    const header = doc.createElement('div');
    header.setAttribute('class', 'flex items-center justify-between gap-2 pb-1.5 border-b border-emerald-800 font-mono');

    const badge = doc.createElement('span');
    badge.setAttribute('class', 'font-bold text-emerald-300 uppercase text-[11px]');
    badge.textContent = `🌿 ${data.title || 'Patient Education Lens'} (${data.gradeLevel || 'Grade 6.0'})`;
    header.appendChild(badge);

    const returnBtn = doc.createElement('button');
    returnBtn.setAttribute('type', 'button');
    returnBtn.setAttribute('data-testid', 'patient-edu-return-btn');
    returnBtn.setAttribute(
      'class',
      'px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 font-mono text-[10px] font-bold cursor-pointer'
    );
    returnBtn.textContent = '↩️ Double-click or click to return';
    returnBtn.addEventListener('click', (ev: MouseEvent) => {
      if (!shouldToggleCardFlip(
        () => this.lastFlipTime,
        v => { this.lastFlipTime = v; },
        () => this.flipGuardUntil,
        v => { this.flipGuardUntil = v; },
        ev,
        0
      )) {
        return;
      }
      this.stateMachine.triggerDoubleFlip();
      this.haptics.triggerDualPulse(25, 40, 25);
      this.applyFlipState(false);
    });
    returnBtn.addEventListener('dblclick', (ev: MouseEvent) => {
      ev.stopPropagation();
    });
    header.appendChild(returnBtn);
    panel.appendChild(header);

    const diagnosisP = doc.createElement('p');
    diagnosisP.setAttribute('class', 'text-emerald-100 leading-relaxed text-xs');
    diagnosisP.textContent = data.diagnosis;
    panel.appendChild(diagnosisP);

    if (data.analogy) {
      const analogyP = doc.createElement('p');
      analogyP.setAttribute('class', 'text-emerald-200/90 italic text-[11px]');
      analogyP.textContent = `💡 ${data.analogy}`;
      panel.appendChild(analogyP);
    }

    if (data.socraticInquiry) {
      const inquiryP = doc.createElement('p');
      inquiryP.setAttribute('class', 'text-cyan-200 text-[11px]');
      inquiryP.textContent = `❓ "${data.socraticInquiry}"`;
      panel.appendChild(inquiryP);
    }

    if (data.homeCareSteps && data.homeCareSteps.length > 0) {
      const list = doc.createElement('ul');
      list.setAttribute('class', 'list-disc pl-4 text-emerald-100 text-[11px] space-y-0.5');
      for (const step of data.homeCareSteps) {
        const li = doc.createElement('li');
        li.textContent = step;
        list.appendChild(li);
      }
      panel.appendChild(list);
    }

    host.appendChild(panel);
    this.backFaceEl = panel;
  }

  private unmountBackFace(): void {
    if (this.backFaceEl) {
      this.backFaceEl.remove();
      this.backFaceEl = null;
    }
    if (this.hiddenFrontNodes.length > 0) {
      for (const { node, prevDisplay } of this.hiddenFrontNodes) {
        if (prevDisplay) {
          this.renderer.setStyle(node, 'display', prevDisplay);
        } else if (node.style) {
          node.style.display = '';
        }
      }
      this.hiddenFrontNodes = [];
    }
  }
}
