import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PocketGullCardComponent } from './pocket-gull-card.component';
import { signal } from '@angular/core';

describe('PocketGullCardComponent', () => {
  let component: PocketGullCardComponent;
  let fixture: ComponentFixture<PocketGullCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PocketGullCardComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(PocketGullCardComponent);
    component = fixture.componentInstance;

    (component as any).title = signal('Clinical Card Title');
    (component as any).icon = signal('M12 2L2 7l10 5 10-5-10-5z');
    (component as any).personaBadge = signal('Gulliver');
    (component as any).flippable = signal(true);
    (component as any).plainText = signal('Plain language explanation for patients.');
    fixture.detectChanges();
  });

  it('1. Initializes and renders card title and persona badge', () => {
    expect(component).toBeTruthy();
    expect(component.title()).toBe('Clinical Card Title');
    expect(component.personaBadge()).toBe('Gulliver');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Clinical Card Title');
    expect(el.textContent).toContain('Gulliver');
  });

  it('2. Computes SVG icon markup from path data', () => {
    const iconHtml = component.iconHtml();
    expect(iconHtml).toBeTruthy();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.bg-primary-10')).toBeTruthy();
  });

  it('3. Renders flippable hint when flippable input is true', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('dblclick 🔄 flip');
  });

  it('4. Flips card over on toggleFlip', () => {
    expect(component.isFlipped()).toBe(false);

    component.toggleFlip();
    fixture.detectChanges();

    expect(component.isFlipped()).toBe(true);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Plain-Language Clinical Rationale');
    expect(el.textContent).toContain('Plain language explanation for patients.');
  });

  it('5. Flips card back when toggleFlip is invoked again after debounce', () => {
    component.toggleFlip();
    fixture.detectChanges();
    expect(component.isFlipped()).toBe(true);

    // Reset debounce timestamp so second flip executes
    (component as any).lastFlipTime = 0;

    component.toggleFlip();
    fixture.detectChanges();
    expect(component.isFlipped()).toBe(false);
  });

  it('6. Flips on real DOM dblclick and returns on a second real DOM dblclick', () => {
    const el = fixture.nativeElement as HTMLElement;
    const outerCard = el.querySelector('.perspective-1000') as HTMLElement;

    outerCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    outerCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    outerCard.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    fixture.detectChanges();
    expect(component.isFlipped()).toBe(true);

    outerCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    outerCard.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    outerCard.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    fixture.detectChanges();
    expect(component.isFlipped()).toBe(false);
  });

  it('7. Does not double-toggle when user double-clicks the "dblclick 🔄 flip" or "✕ Flip Back" / "Double-click anytime to return" buttons at 280ms cadence', () => {
    vi.useFakeTimers();
    try {
      const el = fixture.nativeElement as HTMLElement;
      const outerCard = el.querySelector('.perspective-1000') as HTMLElement;
      const flipBtn = Array.from(el.querySelectorAll('button')).find(b =>
        (b.textContent || '').includes('dblclick 🔄 flip')
      ) as HTMLButtonElement;
      const flipBackBtn = Array.from(el.querySelectorAll('button')).find(b =>
        (b.textContent || '').includes('Flip Back')
      ) as HTMLButtonElement;

      // User double-clicks "dblclick 🔄 flip" at 280ms cadence (exceeding 200ms debounce)
      flipBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      fixture.detectChanges();
      expect(component.isFlipped()).toBe(true);

      vi.advanceTimersByTime(280);
      // Second click of double-click lands on flipBtn or newly revealed top-right flipBackBtn, then dblclick fires
      flipBackBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      outerCard.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      fixture.detectChanges();
      expect(component.isFlipped()).toBe(true);

      // Now user clicks or double-clicks "Double-click anytime to return" button on back face
      vi.advanceTimersByTime(500);
      const bottomReturnBtn = Array.from(el.querySelectorAll('button')).find(b =>
        (b.textContent || '').includes('Double-click anytime to return')
      ) as HTMLButtonElement;
      expect(bottomReturnBtn).toBeTruthy();

      bottomReturnBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      fixture.detectChanges();
      expect(component.isFlipped()).toBe(false);

      vi.advanceTimersByTime(280);
      bottomReturnBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      outerCard.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      fixture.detectChanges();
      expect(component.isFlipped()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
