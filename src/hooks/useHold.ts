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

  useEffect(() => clear, []);

  const vibrate = (): void => {
    if (hapticsEnabled && typeof globalThis.navigator?.vibrate === "function") {
      globalThis.navigator.vibrate(8);
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (disabled || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }

    clear();
    firedRef.current = false;
    pointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    onRepeat();
    vibrate();

    timeoutRef.current = window.setTimeout(() => {
      firedRef.current = true;
      intervalRef.current = window.setInterval(() => {
        onRepeat();
        vibrate();
      }, intervalMs);
    }, initialDelayMs);
  };

  const onPointerUp = (): void => {
    clear();
    pointerRef.current = null;
  };

  const onClick = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (firedRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return { onPointerDown, onPointerUp, onClick };
}
