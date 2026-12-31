import { useEffect, useState } from 'react';

export const idleDelaySeconds = 15;

// Simulation frames and changing readings don't count as user activity.
export function useIdleControls(keepVisible: boolean) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (keepVisible) {
      setIdle(false);
      return;
    }

    const pointers = new Set<number>();
    let timer: number;
    let waking = false;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      if (pointers.size) return;
      timer = window.setTimeout(() => {
        if (!document.activeElement?.matches(':is(button, a):focus-visible, input, textarea, select')) setIdle(true);
      }, idleDelaySeconds * 1000);
    };
    const down = (e: PointerEvent) => {
      waking = e.target instanceof Element && e.target.classList.contains('wake-controls');
      pointers.add(e.pointerId);
      wake();
    };
    // Chrome can retarget the synthetic click to a button that just appeared
    // under the finger. A new pointerdown always starts a fresh interaction.
    const click = (e: MouseEvent) => {
      if (waking && e.detail > 0) {
        e.preventDefault();
        e.stopPropagation();
      }
      waking = false;
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      wake();
    };
    const reset = () => {
      pointers.clear();
      wake();
    };

    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };
    window.addEventListener('pointerdown', down, options);
    window.addEventListener('click', click, { capture: true, signal: controller.signal });
    window.addEventListener('pointerup', up, options);
    window.addEventListener('pointercancel', up, options);
    window.addEventListener('pointermove', wake, options);
    window.addEventListener('wheel', wake, options);
    window.addEventListener('keydown', wake, options);
    window.addEventListener('focusin', wake, options);
    // Making the HUD inert blurs its last tapped button. Only a window
    // blur should reset pointers, or hiding the controls wakes them again.
    window.addEventListener('blur', reset, { signal: controller.signal });
    document.addEventListener('visibilitychange', reset, options);
    wake();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [keepVisible]);
  return idle && !keepVisible;
}
