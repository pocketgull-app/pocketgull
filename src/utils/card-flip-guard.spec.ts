import {
  shouldToggleCardFlip,
  clearCardFlipGuardOnBodyClick,
  shouldToggleMappedCardFlip,
  clearMappedCardFlipGuardOnBodyClick
} from './card-flip-guard';

describe('card-flip-guard DOM gesture coordinator', () => {
  it('enforces programmatic 200ms debounce when no DOM event is passed', () => {
    let last = 0;
    let guard = 0;
    const toggle = () => shouldToggleCardFlip(() => last, v => { last = v; }, () => guard, v => { guard = v; });

    expect(toggle()).toBe(true);
    expect(toggle()).toBe(false);

    last = 0;
    expect(toggle()).toBe(true);
  });

  it('allows back-to-back native dblclick events on card body to flip and immediately return', () => {
    let last = 0;
    let guard = 0;
    const dbl = () =>
      shouldToggleCardFlip(
        () => last,
        v => { last = v; },
        () => guard,
        v => { guard = v; },
        new MouseEvent('dblclick', { bubbles: true, detail: 2 })
      );

    expect(dbl()).toBe(true);
    expect(dbl()).toBe(true);
  });

  it('prevents double-toggling when user double-clicks a flip/return button at slow 350ms cadence', () => {
    vi.useFakeTimers();
    try {
      let last = 0;
      let guard = 0;
      const run = (ev: Event) =>
        shouldToggleCardFlip(() => last, v => { last = v; }, () => guard, v => { guard = v; }, ev);

      // 1st click flips immediately
      expect(run(new MouseEvent('click', { bubbles: true, detail: 1 }))).toBe(true);

      // 350ms later, 2nd click (detail=2) and trailing dblclick(detail=2) must both be suppressed
      vi.advanceTimersByTime(350);
      expect(run(new MouseEvent('click', { bubbles: true, detail: 2 }))).toBe(false);
      expect(run(new MouseEvent('dblclick', { bubbles: true, detail: 2 }))).toBe(false);

      // A subsequent fresh double-click on the card body returns immediately
      clearCardFlipGuardOnBodyClick(v => { guard = v; }, new MouseEvent('click', { bubbles: true, detail: 1 }));
      expect(run(new MouseEvent('dblclick', { bubbles: true, detail: 2 }))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears button guard when user starts a new click(detail=1) gesture on card body within 600ms', () => {
    const lastMap = new Map<string, number>();
    const guardMap = new Map<string, number>();

    expect(shouldToggleMappedCardFlip('card-1', lastMap, guardMap, new MouseEvent('click', { detail: 1 }))).toBe(true);

    // User moves pointer to card body and initiates a fresh double-click
    clearMappedCardFlipGuardOnBodyClick('card-1', guardMap, new MouseEvent('click', { detail: 1 }));
    expect(shouldToggleMappedCardFlip('card-1', lastMap, guardMap, new MouseEvent('dblclick', { detail: 2 }))).toBe(true);
  });
});
