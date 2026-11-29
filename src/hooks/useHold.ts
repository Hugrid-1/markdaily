import { useEffect, useRef } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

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
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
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
    if (hapticsEnabled && typeof navigator.vibrate === "function") {
      navigator.vibrate(8);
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
      if (activeDocument.visibilityState === "hidden") {
        stopAll();
      }
    };

    window.addEventListener("pointerup", onWindowPointerEnd);
    window.addEventListener("pointercancel", onWindowPointerEnd);
    window.addEventListener("blur", onWindowBlur);
    activeDocument.addEventListener("visibilitychange", onVisibilityChange);

    windowStopRef.current = () => {
      window.removeEventListener("pointerup", onWindowPointerEnd);
      window.removeEventListener("pointercancel", onWindowPointerEnd);
      window.removeEventListener("blur", onWindowBlur);
      activeDocument.removeEventListener(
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

  // Keyboard activation: Enter/Space fire a single step; holding the key
  // auto-repeats through native keydown events. preventDefault stops the
  // browser from also synthesizing a click on top of the keyboard path.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) {
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    event.preventDefault();
    vibrate();
    onRepeat();
  };

  return { onPointerDown, onPointerUp, onClick, onKeyDown };
}
