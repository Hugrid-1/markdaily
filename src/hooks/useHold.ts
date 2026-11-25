import { useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

interface HoldOptions {
  onRepeat: () => void;
  disabled?: boolean;
  hapticsEnabled?: boolean;
  initialDelayMs?: number;
  intervalMs?: number;
}

export function useHold({
  onRepeat,
  disabled = false,
  hapticsEnabled = false,
  initialDelayMs = 380,
  intervalMs = 85,
}: HoldOptions): {
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onClick: (event: ReactPointerEvent<HTMLButtonElement>) => void;
} {
  const timeoutRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const firedRef = useRef(false);
  const pointerRef = useRef<number | null>(null);
  /** Window-level safety net, active while a hold repeats. When the card
   * reorders (e.g. a completed goal sinks to the bottom), the DOM node is
   * momentarily disconnected — pointer capture is lost and the button's
   * own pointerup never fires, which used to leave the repeat interval
   * running forever. */
  const windowStopRef = useRef<(() => void) | null>(null);

  const clear = (): void => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const stopAll = (): void => {
    clear();
    pointerRef.current = null;
    if (windowStopRef.current !== null) {
      windowStopRef.current();
      windowStopRef.current = null;
    }
  };

  useEffect(() => stopAll, []);

  const vibrate = (): void => {
    if (hapticsEnabled && typeof globalThis.navigator?.vibrate === "function") {
      globalThis.navigator.vibrate(8);
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (disabled || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }

    stopAll();
    firedRef.current = false;
    pointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    onRepeat();
    vibrate();

    const onWindowPointerEnd = (nativeEvent: PointerEvent): void => {
      if (
        pointerRef.current === null ||
        nativeEvent.pointerId === pointerRef.current
      ) {
        stopAll();
      }
    };
    const onWindowBlur = (): void => stopAll();
    const onVisibilityChange = (): void => {
      if (globalThis.document.visibilityState === "hidden") {
        stopAll();
      }
    };

    globalThis.window.addEventListener("pointerup", onWindowPointerEnd);
    globalThis.window.addEventListener("pointercancel", onWindowPointerEnd);
    globalThis.window.addEventListener("blur", onWindowBlur);
    globalThis.document.addEventListener(
      "visibilitychange",
      onVisibilityChange,
    );

    windowStopRef.current = () => {
      globalThis.window.removeEventListener("pointerup", onWindowPointerEnd);
      globalThis.window.removeEventListener(
        "pointercancel",
        onWindowPointerEnd,
      );
      globalThis.window.removeEventListener("blur", onWindowBlur);
      globalThis.document.removeEventListener(
        "visibilitychange",
        onVisibilityChange,
      );
    };

    timeoutRef.current = window.setTimeout(() => {
      firedRef.current = true;
      intervalRef.current = window.setInterval(() => {
        onRepeat();
        vibrate();
      }, intervalMs);
    }, initialDelayMs);
  };

  const onPointerUp = (): void => {
    stopAll();
  };

  const onClick = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (firedRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return { onPointerDown, onPointerUp, onClick };
}
