import '@angular/compiler';
import { Component, ElementRef, Renderer2, createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PatientEducationFlipDirective, IPatientEducationFlipData } from './patient-education-flip.directive';
import { DoubleFlipStateMachineService } from '../services/double-flip-state-machine.service';
import { BioHapticFeedbackService } from '../services/hardware/bio-haptic-feedback.service';

@Component({
  standalone: true,
  imports: [PatientEducationFlipDirective],
  template: `
    <div data-testid="edu-card" [appPatientEducationFlip]="eduData">
      <h4 data-testid="front-heading">RCT Clinical Evidence</h4>
      <p data-testid="front-body">Hazard ratio 0.68 (95% CI 0.54-0.85)</p>
    </div>
  `
})
class TestPatientEduHostComponent {
  eduData: IPatientEducationFlipData = {
    title: 'Plain-Language Heart Recovery Study',
    gradeLevel: 'Grade 6.0',
    diagnosis: 'Daily brisk walking lowers cardiovascular strain by roughly one third.',
    analogy: 'Like tuning an engine so it runs cooler at highway speed.',
    socraticInquiry: 'Which 15-minute window feels easiest for a gentle walk?',
    homeCareSteps: ['Walk 15 minutes after breakfast', 'Sip water before and after']
  };
}

describe('PatientEducationFlipDirective Unit Suite', () => {
  let directive: PatientEducationFlipDirective;
  let stateMachine: DoubleFlipStateMachineService;
  let elementRefMock: ElementRef;
  let rendererMock: Renderer2;
  let hapticsMock: BioHapticFeedbackService;

  beforeEach(() => {
    stateMachine = new DoubleFlipStateMachineService();

    const mockNativeElement = {
      id: 'test_card_1',
      style: {},
      classList: new Set<string>()
    };

    elementRefMock = { nativeElement: mockNativeElement } as ElementRef;

    rendererMock = {
      setStyle: vi.fn((el, prop, val) => { el.style[prop] = val; }),
      addClass: vi.fn((el, cls) => { el.classList.add(cls); }),
      removeClass: vi.fn((el, cls) => { el.classList.delete(cls); })
    } as unknown as Renderer2;

    hapticsMock = {
      triggerDualPulse: vi.fn()
    } as unknown as BioHapticFeedbackService;

    const injector = createEnvironmentInjector([
      { provide: ElementRef, useValue: elementRefMock },
      { provide: Renderer2, useValue: rendererMock },
      { provide: DoubleFlipStateMachineService, useValue: stateMachine },
      { provide: BioHapticFeedbackService, useValue: hapticsMock }
    ], undefined as any);

    directive = runInInjectionContext(injector, () => new PatientEducationFlipDirective());
  });

  it('should initialize directive with perspective 1000px', () => {
    expect(directive).toBeTruthy();
    expect(rendererMock.setStyle).toHaveBeenCalledWith(elementRefMock.nativeElement, 'perspective', '1000px');
  });

  it('should confirm flip on double click safety interlock', () => {
    expect(directive.isFlipped()).toBe(false);

    // Click 1 -> PENDING_SECOND_CLICK
    stateMachine.registerClick('test_card_1');

    // Click 2 -> CONFIRMED_ACTION
    directive.onDblClick({ stopPropagation: vi.fn() } as any);

    expect(directive.isFlipped()).toBe(true);
    expect(hapticsMock.triggerDualPulse).toHaveBeenCalledWith(25, 40, 25);
    expect(rendererMock.setStyle).toHaveBeenCalledWith(elementRefMock.nativeElement, 'transform', 'rotateY(180deg)');
  });

  describe('Real DOM Browser dblclick Flip & Return Interactions', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [TestPatientEduHostComponent],
        providers: [
          DoubleFlipStateMachineService,
          { provide: BioHapticFeedbackService, useValue: { triggerDualPulse: vi.fn() } }
        ]
      }).compileComponents();
    });

    it('flips on a SINGLE real DOM dblclick (without needing 4 clicks) and renders upright Patient Education back face', () => {
      const fixture = TestBed.createComponent(TestPatientEduHostComponent);
      fixture.detectChanges();

      const card = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="edu-card"]') as HTMLElement;
      const frontHeading = card.querySelector('[data-testid="front-heading"]') as HTMLElement;

      // Simulate real browser double-click sequence: click(1) -> click(2) -> dblclick(2)
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      fixture.detectChanges();

      expect(card.classList.contains('patient-lens-flipped')).toBe(true);
      const backFace = card.querySelector('[data-testid="patient-edu-backface"]') as HTMLElement;
      expect(backFace).toBeTruthy();
      expect(backFace.style.transform).toContain('rotateY(180deg)');
      expect(backFace.textContent).toContain('Plain-Language Heart Recovery Study');
      expect(backFace.textContent).toContain('Daily brisk walking lowers cardiovascular strain');
      expect(frontHeading.style.display).toBe('none');

      // Second real browser double-click returns card to front face and restores front children
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      fixture.detectChanges();

      expect(card.classList.contains('patient-lens-flipped')).toBe(false);
      expect(card.querySelector('[data-testid="patient-edu-backface"]')).toBeNull();
      expect(frontHeading.style.display).not.toBe('none');
    });

    it('returns cleanly without double-toggling when back-face return button is clicked OR double-clicked', () => {
      const fixture = TestBed.createComponent(TestPatientEduHostComponent);
      fixture.detectChanges();

      const card = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="edu-card"]') as HTMLElement;
      card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      fixture.detectChanges();

      const returnBtn = card.querySelector('[data-testid="patient-edu-return-btn"]') as HTMLButtonElement;
      expect(returnBtn).toBeTruthy();

      // Simulate double-clicking the return button at 280ms cadence
      vi.useFakeTimers();
      try {
        returnBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
        vi.advanceTimersByTime(280);
        card.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
        card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
        fixture.detectChanges();

        expect(card.classList.contains('patient-lens-flipped')).toBe(false);
        expect(card.querySelector('[data-testid="patient-edu-backface"]')).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
