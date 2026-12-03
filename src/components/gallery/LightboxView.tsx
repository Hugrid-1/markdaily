import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useDjpContext } from "../ui/DjpProvider";
import { vaultResourceUrl } from "../../data/resource";
import { formatLongDate } from "../../utils/date";
import type { LightboxPhoto } from "./Lightbox";

import { t } from "../../i18n";
const MAX_SCALE = 5;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 28;
const SWIPE_PX = 60;

interface LightboxViewProps {
  photos: LightboxPhoto[];
  startIndex: number;
  onOpenDay: ((date: string) => void) | null;
  onClose: () => void;
}

/**
 * Fullscreen photo viewer: arrows/keys/swipe navigation, double-tap and
 * pinch zoom with reset on photo change, focus trap inside the Obsidian
 * modal, «Открыть день» hand-off.
 */
export function LightboxView({
  photos,
  startIndex,
  onOpenDay,
  onClose,
}: LightboxViewProps): ReactNode {
  const { app } = useDjpContext();
  const containerRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(
    Math.max(0, Math.min(startIndex, photos.length - 1)),
  );
  const [zoom, setZoom] = useState({ scale: 1, x: 0, y: 0 });
  const [broken, setBroken] = useState(false);

  const photo = photos[index];
  const url = photo ? vaultResourceUrl(app, photo.link) : null;

  // The failure belongs to one attachment only: without the reset a
  // single broken photo permanently broke the whole lightbox session.
  useEffect(() => {
    setBroken(false);
  }, [photo?.link]);

  const go = useCallback(
    (delta: number): void => {
      setIndex((current) => {
        const next = current + delta;
        if (next < 0 || next >= photos.length) {
          return current;
        }
        return next;
      });
    },
    [photos.length],
  );

  const step = useCallback(
    (delta: number): void => {
      setZoom({ scale: 1, x: 0, y: 0 });
      go(delta);
    },
    [go],
  );

  // Keyboard: arrows navigate, Tab is trapped inside the modal.
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
        return;
      }
      if (event.key === "Tab") {
        const modal = containerRef.current?.closest(".modal");
        if (!modal) {
          return;
        }
        const focusables = Array.from(
          modal.querySelectorAll<HTMLElement>(
            "button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
          ),
        ).filter((element) => element.offsetParent !== null);
        if (focusables.length === 0) {
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = activeDocument.activeElement;
        if (event.shiftKey && (active === first || active === modal)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };

    activeDocument.addEventListener("keydown", handler, true);
    return () => activeDocument.removeEventListener("keydown", handler, true);
  }, [step]);

  // Live zoom mirror for pointer handlers (listeners attach once).
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  // Pointer interaction: swipe navigation at scale 1, pinch zoom + pan
  // when zoomed, double-tap toggles zoom. Mutable state lives in refs so
  // rapid zoom updates never re-attach the listeners mid-gesture.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const pointers = new Map<number, { x: number; y: number }>();
    let pinchStart: { distance: number; scale: number } | null = null;
    let panStart: { x: number; y: number; ox: number; oy: number } | null =
      null;
    let swipeStart: { x: number; y: number } | null = null;
    let lastTap: { time: number; x: number; y: number } | null = null;

    const distanceBetween = (): number => {
      const points = Array.from(pointers.values());
      const [a, b] = points as [
        { x: number; y: number },
        { x: number; y: number },
      ];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const applyZoom = (next: { scale: number; x: number; y: number }): void => {
      zoomRef.current = next;
      setZoom(next);
    };

    const handleDown = (event: PointerEvent): void => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      // Pointer capture retargets the following click to the container,
      // which ate every button press (Закрыть, стрелки, «Открыть день»).
      // Controls get no capture, so their clicks land normally.
      const targetNode = event.target as Node | null;
      const onControl =
        targetNode?.instanceOf(Element) &&
        (targetNode.closest("button") !== null ||
          targetNode.closest(".djp-lightbox__bar") !== null ||
          targetNode.closest(".djp-lightbox__actions") !== null);
      if (!onControl) {
        element.setPointerCapture(event.pointerId);
      }

      const zoomNow = zoomRef.current;

      if (pointers.size === 1) {
        swipeStart = { x: event.clientX, y: event.clientY };
        if (zoomNow.scale > 1) {
          panStart = {
            x: event.clientX,
            y: event.clientY,
            ox: zoomNow.x,
            oy: zoomNow.y,
          };
        }

        // Double-tap zoom toggle.
        const previous = lastTap;
        const now = Date.now();
        if (
          previous &&
          now - previous.time < DOUBLE_TAP_MS &&
          Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <
            DOUBLE_TAP_PX
        ) {
          applyZoom(
            zoomNow.scale > 1
              ? { scale: 1, x: 0, y: 0 }
              : { scale: 2.4, x: 0, y: 0 },
          );
          lastTap = null;
          swipeStart = null;
          panStart = null;
          return;
        }
        lastTap = { time: now, x: event.clientX, y: event.clientY };
      } else if (pointers.size === 2) {
        pinchStart = { distance: distanceBetween(), scale: zoomNow.scale };
        swipeStart = null;
        panStart = null;
      }
    };

    const handleMove = (event: PointerEvent): void => {
      if (!pointers.has(event.pointerId)) {
        return;
      }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const zoomNow = zoomRef.current;

      if (pointers.size === 2 && pinchStart) {
        const distance = distanceBetween();
        const scale = Math.max(
          1,
          Math.min(
            MAX_SCALE,
            pinchStart.scale * (distance / pinchStart.distance),
          ),
        );
        applyZoom({ ...zoomNow, scale });
        return;
      }

      if (pointers.size === 1 && panStart && zoomNow.scale > 1) {
        applyZoom({
          ...zoomNow,
          x: panStart.ox + (event.clientX - panStart.x),
          y: panStart.oy + (event.clientY - panStart.y),
        });
      }
    };

    const handleUp = (event: PointerEvent): void => {
      pointers.delete(event.pointerId);
      const zoomNow = zoomRef.current;

      if (pointers.size < 2) {
        pinchStart = null;
      }
      if (pointers.size === 0) {
        panStart = null;
        const targetNode = event.target as Node | null;
        if (
          swipeStart &&
          zoomNow.scale === 1 &&
          !(targetNode?.instanceOf(Element) && targetNode.closest("button"))
        ) {
          const deltaX = event.clientX - swipeStart.x;
          const deltaY = event.clientY - swipeStart.y;
          if (
            Math.abs(deltaX) >= SWIPE_PX &&
            Math.abs(deltaX) > Math.abs(deltaY)
          ) {
            step(deltaX < 0 ? 1 : -1);
          }
        }
        swipeStart = null;
      }
    };

    const handleWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const zoomNow = zoomRef.current;
      const scale = Math.max(
        1,
        Math.min(MAX_SCALE, zoomNow.scale * (event.deltaY < 0 ? 1.12 : 0.89)),
      );
      applyZoom(
        scale === 1 ? { scale: 1, x: 0, y: 0 } : { ...zoomNow, scale },
      );
    };

    element.addEventListener("pointerdown", handleDown);
    element.addEventListener("pointermove", handleMove);
    element.addEventListener("pointerup", handleUp);
    element.addEventListener("pointercancel", handleUp);
    element.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      element.removeEventListener("pointerdown", handleDown);
      element.removeEventListener("pointermove", handleMove);
      element.removeEventListener("pointerup", handleUp);
      element.removeEventListener("pointercancel", handleUp);
      element.removeEventListener("wheel", handleWheel);
    };
  }, [step]);

  if (!photo) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="djp-lightbox__view"
      role="dialog"
      aria-modal="true"
      aria-label={t("lightbox.viewAria", { date: formatLongDate(photo.date) })}
      data-gallery-lightbox="true"
    >
      <div className="djp-lightbox__stage">
        {url && !broken ? (
          <img
            key={photo.link}
            src={url}
            alt={t("lightbox.photoAlt", { date: formatLongDate(photo.date) })}
            className="djp-lightbox__image"
            draggable={false}
            onError={() => setBroken(true)}
            style={{
              transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`,
              // Token duration: collapses under reduce-motion like the
              // rest of the plugin's transitions.
              transition: "transform var(--djp-duration-fast) ease-out",
              touchAction: "none",
            }}
          />
        ) : (
          <div className="djp-lightbox__missing">
            <span aria-hidden="true">🖼</span>
            <span>{t("photos.missing")}</span>
          </div>
        )}
      </div>

      <footer className="djp-lightbox__bar">
        <button
          type="button"
          className="djp-lightbox__nav"
          onClick={() => step(-1)}
          disabled={index === 0}
          aria-label={t("lightbox.prevAria")}
        >
          ‹
        </button>

        <div className="djp-lightbox__caption">
          <div className="djp-lightbox__counter">
            {t("lightbox.counter", { index: index + 1, total: photos.length })}
          </div>
          <div className="djp-lightbox__date">{formatLongDate(photo.date)}</div>
        </div>

        <button
          type="button"
          className="djp-lightbox__nav"
          onClick={() => step(1)}
          disabled={index === photos.length - 1}
          aria-label={t("lightbox.nextAria")}
        >
          ›
        </button>
      </footer>

      <div className="djp-lightbox__actions">
        {onOpenDay ? (
          <button
            type="button"
            className="djp-lightbox__action"
            onClick={() => onOpenDay(photo.date)}
          >
            {t("lightbox.openDay")}
          </button>
        ) : null}
        <button
          type="button"
          className="djp-lightbox__action"
          onClick={() => setZoom({ scale: 1, x: 0, y: 0 })}
          disabled={zoom.scale === 1}
          aria-label={t("lightbox.resetAria")}
        >
          {t("lightbox.reset")}
        </button>
        <button
          type="button"
          className="djp-lightbox__action"
          onClick={onClose}
          aria-label={t("lightbox.closeAria")}
        >
          {t("lightbox.close")}
        </button>
      </div>
    </div>
  );
}
