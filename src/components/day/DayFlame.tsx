import { useEffect, useMemo, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../utils/classnames";
import { flameParticleCount, flameTier } from "./flame";
import type { FlameTier } from "./flame";

interface DayFlameProps {
  /** Same completed/total/ratio the ring shows. */
  total: number;
  ratio: number;
  /** Ignition (right after a successful close): one grow-in + pulse. */
  ignite?: boolean;
}

/**
 * «Огонь дня» — inline SVG flame inside the summary ring, above the exact
 * percentage. Decorative only: aria-hidden, transform/opacity animations,
 * transform-origin at the bottom, no blur filters. After ignition the
 * flame keeps a quiet idle sway (3–5 % height) and pauses when hidden.
 */
export function DayFlame({ total, ratio, ignite = false }: DayFlameProps): ReactNode {
  const tier = flameTier(total, ratio);
  const particles = useMemo(
    () => flameParticleCount(total, ratio),
    [ratio, total],
  );
  const containerRef = useRef<HTMLDivElement>(null);

  // Stop the animations when the summary is off-screen or the document is
  // hidden; resume on return.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    let inView = true;
    let pageVisible = !globalThis.document.hidden;

    const apply = (): void => {
      element.toggleAttribute("data-flame-paused", !(inView && pageVisible));
    };

    const observer = new IntersectionObserver((entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      apply();
    });
    observer.observe(element);

    const onVisibility = (): void => {
      pageVisible = !globalThis.document.hidden;
      apply();
    };
    globalThis.document.addEventListener("visibilitychange", onVisibility);

    apply();

    return () => {
      observer.disconnect();
      globalThis.document.removeEventListener(
        "visibilitychange",
        onVisibility,
      );
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={cn("djp-flame", `djp-flame--${tier as FlameTier}`)}
      data-tier={tier}
      aria-hidden="true"
    >
      <svg
        className={cn("djp-flame__svg", ignite ? "is-ignited" : "")}
        viewBox="0 0 100 120"
        role="presentation"
        focusable="false"
      >
        <defs>
          <radialGradient id="djp-flame-halo" cx="50%" cy="70%" r="60%">
            <stop offset="0%" stopColor="rgba(255, 170, 60, 0.55)" />
            <stop offset="100%" stopColor="rgba(255, 170, 60, 0)" />
          </radialGradient>
        </defs>

        {/* мягкий отдельный ореол */}
        <ellipse
          className="djp-flame__halo"
          cx="50"
          cy="82"
          rx="46"
          ry="38"
          fill="url(#djp-flame-halo)"
        />

        {/* внешний оранжевый слой */}
        <path
          className="djp-flame__layer djp-flame__layer--outer"
          d="M50 18 C58 34 74 44 74 66 C74 88 63 104 50 104 C37 104 26 88 26 66 C26 44 42 34 50 18 Z"
        />
        {/* средний янтарный слой */}
        <path
          className="djp-flame__layer djp-flame__layer--mid"
          d="M50 40 C56 52 66 58 66 74 C66 90 59 100 50 100 C41 100 34 90 34 74 C34 58 44 52 50 40 Z"
        />
        {/* внутренний жёлтый слой */}
        <path
          className="djp-flame__layer djp-flame__layer--inner"
          d="M50 64 C53 72 58 76 58 85 C58 94 54 98 50 98 C46 98 42 94 42 85 C42 76 47 72 50 64 Z"
        />

        {/* нейтральная искра для дней без целей */}
        <circle className="djp-flame__spark" cx="50" cy="92" r="5" />
      </svg>

      {ignite && particles > 0 ? (
        <div className="djp-flame__particles">
          {Array.from({ length: particles }, (_, index) => (
            <span
              key={index}
              className="djp-flame__particle"
              style={
                {
                  "--dx": `${(index % 5) - 2}0px`,
                  "--delay": `${index * 90}ms`,
                  "--dur": `${900 + (index % 4) * 180}ms`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
