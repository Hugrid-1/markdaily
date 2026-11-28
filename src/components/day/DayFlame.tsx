import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { cn } from "../../utils/classnames";
import { flameTier } from "./flame";
import { FlameRenderer } from "./flame-renderer";

interface DayFlameProps {
  /** Same completed/total/ratio the ring shows. */
  total: number;
  ratio: number;
  /** Ignition (right after a successful close): spark fan on bright/gold. */
  ignite?: boolean;
}

/**
 * «Огонь дня» — canvas flame inside the summary flameslot, painted from
 * pure geometry (flame-shape.ts). Decorative only: aria-hidden, paused
 * when off-screen or the document is hidden, one static frame under
 * reduced motion.
 */
export function DayFlame({ total, ratio, ignite = false }: DayFlameProps): ReactNode {
  const tier = flameTier(total, ratio);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<FlameRenderer | null>(null);
  const ignitedRef = useRef(false);

  // Reduced motion: the plugin setting adds a body class; the system
  // preference covers everything else. Checked on mount — the summary is
  // short-lived, mid-scene toggles are not a real scenario.
  const reduced = useMemo(() => {
    if (
      activeDocument.body?.classList.contains("djp-reduced-motion") ||
      activeDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)")
        .matches === true
    ) {
      return true;
    }
    return false;
  }, []);

  // One renderer per mount; start/stop follows visibility.
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) {
      return;
    }

    const renderer = new FlameRenderer(canvas);
    rendererRef.current = renderer;
    renderer.setReducedMotion(reduced);
    renderer.resize();
    renderer.start();

    let inView = true;
    let pageVisible = !activeDocument.hidden;

    const apply = (): void => {
      if (inView && pageVisible) {
        renderer.start();
      } else {
        renderer.stop();
      }
    };

    const observer = new IntersectionObserver((entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      apply();
    });
    observer.observe(container);

    const resizeObserver = new ResizeObserver(() => renderer.resize());
    resizeObserver.observe(container);

    const onVisibility = (): void => {
      pageVisible = !activeDocument.hidden;
      apply();
    };
    activeDocument.addEventListener("visibilitychange", onVisibility);

    apply();

    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
      activeDocument.removeEventListener("visibilitychange", onVisibility);
      renderer.stop();
      rendererRef.current = null;
    };
  }, [reduced]);

  useEffect(() => {
    rendererRef.current?.setTier(tier);
  }, [tier]);

  // Ignite exactly once per mount while the prop is up.
  useEffect(() => {
    if (!ignite) {
      ignitedRef.current = false;
      return;
    }
    if (ignitedRef.current) {
      return;
    }
    ignitedRef.current = true;
    rendererRef.current?.ignite(performance.now());
  }, [ignite]);

  return (
    <div
      ref={containerRef}
      className={cn("djp-flame", `djp-flame--${tier}`)}
      data-tier={tier}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="djp-flame__canvas" />
    </div>
  );
}
