/**
 * Shared DOM gesture coordinator for 3D card flip (`dblclick`) and flip-back / return controls.
 *
 * Prevents three real-world browser event failures:
 * 1. Click-vs-DblClick Double-Toggle Race: Double-clicking an explicit `"dblclick 🔄 flip"` or
 *    `"Flip Back"` / `"Double-click to return"` button (at any 50-550ms cadence) flips once on
 *    `click` #1 (`detail <= 1`), ignores `click` #2 (`detail > 1`), and suppresses the trailing
 *    `dblclick` that bubbles or fires on the common-ancestor card container after face swap.
 * 2. Immediate `dblclick` Return: Consecutive `dblclick` gestures on the card body always flip and
 *    return reliably without being swallowed by programmatic debounce timers.
 * 3. Programmatic Unit-Test Compatibility: Calling `toggleFlip()` with no `Event` preserves the
 *    `200ms` programmatic debounce expected by existing unit specs (safe even under `Object.create`).
 */
export function shouldToggleCardFlip(
  getLastTime: () => number,
  setLastTime: (ms: number) => void,
  getGuardUntil: () => number,
  setGuardUntil: (ms: number) => void,
  event?: Event,
  programmaticDebounceMs = 200
): boolean {
  const now = Date.now();

  if (!event) {
    const last = getLastTime() || 0;
    if (programmaticDebounceMs > 0 && now - last < programmaticDebounceMs) {
      return false;
    }
    setLastTime(now);
    setGuardUntil(0);
    return true;
  }

  if (typeof event.stopPropagation === 'function') {
    event.stopPropagation();
  }

  const detail = (event as MouseEvent).detail ?? 0;

  if (event.type === 'click') {
    if (detail > 1) {
      setGuardUntil(now + 600);
      return false;
    }
    setLastTime(now);
    setGuardUntil(detail === 1 ? now + 600 : 0);
    return true;
  }

  if (event.type === 'dblclick') {
    const guardUntil = getGuardUntil() || 0;
    if (guardUntil > now) {
      setGuardUntil(0);
      return false;
    }
    setLastTime(now);
    setGuardUntil(0);
    return true;
  }

  setLastTime(now);
  setGuardUntil(0);
  return true;
}

export function clearCardFlipGuardOnBodyClick(
  setGuardUntil: (ms: number) => void,
  event?: Event
): void {
  if (!event) return;
  const detail = (event as MouseEvent).detail ?? 0;
  if (detail <= 1) {
    setGuardUntil(0);
  }
}

export function shouldToggleMappedCardFlip(
  key: string | number,
  lastTimeMap: Map<any, number>,
  guardMap: Map<any, number>,
  event?: Event,
  programmaticDebounceMs = 200
): boolean {
  return shouldToggleCardFlip(
    () => lastTimeMap.get(key) || 0,
    v => lastTimeMap.set(key, v),
    () => guardMap.get(key) || 0,
    v => guardMap.set(key, v),
    event,
    programmaticDebounceMs
  );
}

export function clearMappedCardFlipGuardOnBodyClick(
  key: string | number,
  guardMap: Map<any, number>,
  event?: Event
): void {
  clearCardFlipGuardOnBodyClick(v => guardMap.set(key, v), event);
}
