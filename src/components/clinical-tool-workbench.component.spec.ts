import '@angular/compiler';
import { runInInjectionContext, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ClinicalToolWorkbenchComponent } from './clinical-tool-workbench.component';
import { DoubleFlipStateMachineService } from '../services/double-flip-state-machine.service';
import { ClinicalIntelligenceService } from '../services/clinical-intelligence.service';
import { BioHapticFeedbackService } from '../services/hardware/bio-haptic-feedback.service';
import { PatientStateService } from '../services/patient-state.service';

describe('ClinicalToolWorkbenchComponent Signal & Double-Flip Behavioral Suite', () => {
  let component: ClinicalToolWorkbenchComponent;
  let stateMachine: DoubleFlipStateMachineService;

  beforeEach(() => {
    stateMachine = new DoubleFlipStateMachineService();
    const injector = createEnvironmentInjector([
      { provide: PatientStateService, useValue: { isDemoMode: () => false } },
      { provide: DoubleFlipStateMachineService, useValue: stateMachine },
      { provide: ClinicalIntelligenceService, useValue: {} },
      { provide: BioHapticFeedbackService, useValue: { triggerDualPulse: vi.fn() } }
    ], undefined as any);

    component = runInInjectionContext(injector, () => new ClinicalToolWorkbenchComponent());
  });

  it('should initialize all workbench tools as operational', () => {
    expect(component).toBeTruthy();
    expect(component.tools().length).toBe(8);
    expect(component.operationalCount()).toBe(8);
  });

  it('should flip card on double-click safety interlock confirmation', () => {
    const toolId = 'tool_double_flip';
    const initialFlipped = component.tools().find(t => t.id === toolId)?.isFlipped;
    expect(initialFlipped).toBe(false);

    // Click 1 -> PENDING_SECOND_CLICK
    component.onCardDblClick(toolId);
    expect(component.tools().find(t => t.id === toolId)?.isFlipped).toBe(false);

    // Click 2 within 300ms window -> CONFIRMED_ACTION -> Flipped!
    component.onCardDblClick(toolId);
    expect(component.tools().find(t => t.id === toolId)?.isFlipped).toBe(true);
  });

  it('should switch between new enterprise studio tabs (commercial, ssa, jurisdiction, mandiant, mandarinate)', () => {
    expect(component.activeWorkbenchTab()).toBe('commercial');

    component.activeWorkbenchTab.set('ssa');
    expect(component.activeWorkbenchTab()).toBe('ssa');

    component.activeWorkbenchTab.set('jurisdiction');
    expect(component.activeWorkbenchTab()).toBe('jurisdiction');

    component.activeWorkbenchTab.set('commercial');
    expect(component.activeWorkbenchTab()).toBe('commercial');

    component.activeWorkbenchTab.set('mandiant');
    expect(component.activeWorkbenchTab()).toBe('mandiant');

    component.activeWorkbenchTab.set('mandarinate');
    expect(component.activeWorkbenchTab()).toBe('mandarinate');

    component.activeWorkbenchTab.set('posology');
    expect(component.activeWorkbenchTab()).toBe('posology');
  });

  it('should curate core clinical tabs by default and expand on showExtendedLabs toggle', () => {
    // Default: only core tabs (9)
    expect(component.showExtendedLabs()).toBe(false);
    expect(component.visibleTabs().length).toBe(9);
    expect(component.visibleTabs().map(t => t.id)).toEqual(
      expect.arrayContaining(['commercial', 'decad', 'whonih', 'tools', 'rxguard', 'posology', 'velocity', 'dxradar', 'scribe'])
    );

    // Toggle on: all 30 tabs visible
    component.showExtendedLabs.set(true);
    expect(component.visibleTabs().length).toBe(30);

    // Toggle off: collapses back to 9
    component.showExtendedLabs.set(false);
    expect(component.visibleTabs().length).toBe(9);

    // If an extended tab is selected, it is preserved in visibleTabs
    component.activeWorkbenchTab.set('mandarinate');
    expect(component.visibleTabs().length).toBe(10);
    expect(component.visibleTabs().some(t => t.id === 'mandarinate')).toBe(true);
  });

  it('should run self-diagnostic suite on all tools', async () => {
    component.runAllDiagnostics();
    expect(component.tools().every(t => t.status === 'TESTING')).toBe(true);

    await new Promise<void>((resolve) => setTimeout(resolve, 700));
    expect(component.tools().every(t => t.status === 'PASS')).toBe(true);
  });

  describe('Real DOM dblclick Flip & Return Interactions', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ClinicalToolWorkbenchComponent],
        providers: [
          DoubleFlipStateMachineService,
          { provide: PatientStateService, useValue: { isDemoMode: () => false } },
          { provide: ClinicalIntelligenceService, useValue: {} },
          { provide: BioHapticFeedbackService, useValue: { triggerDualPulse: vi.fn() } }
        ]
      }).compileComponents();
    });

    it('flips workbench card on a single real DOM dblclick and returns on a second real DOM dblclick', () => {
      const fixture = TestBed.createComponent(ClinicalToolWorkbenchComponent);
      const comp = fixture.componentInstance;
      comp.activeWorkbenchTab.set('tools');
      fixture.detectChanges();

      const firstCard = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="workbench-card"]') as HTMLElement;
      expect(firstCard).toBeTruthy();
      expect(firstCard.textContent).toContain('Double-click for Patient Lens');

      // 1st real browser double-click -> flips to Patient Education Lens
      firstCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      firstCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      firstCard.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      fixture.detectChanges();

      expect(comp.tools()[0].isFlipped).toBe(true);
      expect(firstCard.textContent).toContain('Patient Education Lens');
      expect(firstCard.textContent).toContain('Return to Clinician');

      // 2nd real browser double-click -> returns to Clinician front face
      firstCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      firstCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      firstCard.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      fixture.detectChanges();

      expect(comp.tools()[0].isFlipped).toBe(false);
      expect(firstCard.textContent).toContain('Double-click for Patient Lens');
    });

    it('flips and returns cleanly when clicking OR double-clicking the Patient Lens / Return to Clinician buttons', () => {
      const fixture = TestBed.createComponent(ClinicalToolWorkbenchComponent);
      const comp = fixture.componentInstance;
      comp.activeWorkbenchTab.set('tools');
      fixture.detectChanges();

      const firstCard = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="workbench-card"]') as HTMLElement;
      const flipBtn = Array.from(firstCard.querySelectorAll('button')).find(b =>
        (b.textContent || '').includes('Double-click for Patient Lens')
      ) as HTMLButtonElement;
      expect(flipBtn).toBeTruthy();

      // Double-clicking the "Double-click for Patient Lens" button at 260ms cadence must flip ONCE (not bounce back)
      vi.useFakeTimers();
      try {
        flipBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
        fixture.detectChanges();
        expect(comp.tools()[0].isFlipped).toBe(true);

        vi.advanceTimersByTime(260);
        firstCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
        firstCard.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
        fixture.detectChanges();
        expect(comp.tools()[0].isFlipped).toBe(true);

        // Single-clicking "Return to Clinician" returns immediately
        const returnBtn = Array.from(firstCard.querySelectorAll('button')).find(b =>
          (b.textContent || '').includes('Return to Clinician')
        ) as HTMLButtonElement;
        expect(returnBtn).toBeTruthy();

        vi.advanceTimersByTime(300);
        returnBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
        fixture.detectChanges();
        expect(comp.tools()[0].isFlipped).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
