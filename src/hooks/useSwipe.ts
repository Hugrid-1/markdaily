import { useEffect } from "react";
import type { RefObject } from "react";

interface SwipeHandlers {
  onBackward: () => void;
  onForward: () => void;
  enabled?: boolean;
}

const IGNORE_SELECTOR =
  "button,input,textarea,select,audio,video,[data-swipe-ignore]";

export function useSwipe(
  containerRef: RefObject<HTMLElement | null>,
  handlers: SwipeHandlers,
): void {
  useEffect(() => {
    const element = containerRef.current;

    if (!element || handlers.enabled === false) {
      return;
    }

    let startX = 0;
    let startY = 0;
    let pointerId: number | null = null;
    let tracked = false;

    const handleDown = (event: PointerEvent): void => {
      if (event.pointerType === "mouse" || event.button !== 0) {
        return;
      }

      const target = event.target;
      if (
        !(target instanceof Element) ||
        target.closest(IGNORE_SELECTOR)
      ) {
        return;
      }

      startX = event.clientX;
      startY = event.clientY;
      pointerId = event.pointerId;
      tracked = true;
    };

    const handleUp = (event: PointerEvent): void => {
      if (!tracked || event.pointerId !== pointerId) {
        return;
      }

      tracked = false;
      pointerId = null;
      const deltaX = event.clientX - startX;
      const deltaY = event.clientY - startY;

      if (
        Math.abs(deltaX) < 72 ||
        Math.abs(deltaX) < Math.abs(deltaY) * 1.4
      ) {
        return;
      }

      if (deltaX > 0) {
        handlers.onBackward();
      } else {
        handlers.onForward();
      }
    };

    const handleCancel = (): void => {
      tracked = false;
      pointerId = null;
    };

    element.addEventListener("pointerdown", handleDown);
    element.addEventListener("pointerup", handleUp);
    element.addEventListener("pointercancel", handleCancel);

    return () => {
      element.removeEventListener("pointerdown", handleDown);
      element.removeEventListener("pointerup", handleUp);
      element.removeEventListener("pointercancel", handleCancel);
    };
  }, [
    containerRef,
    handlers.enabled,
    handlers.onBackward,
    handlers.onForward,
  ]);
}
