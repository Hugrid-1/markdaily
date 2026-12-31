import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { cn } from "../../utils/classnames";

interface DaySectionProps {
  /** Stable id used for aria-controls / element id. */
  id: string;
  title: string;
  /** Short summary shown in the header while collapsed, e.g. `3 фото · 2 аудио`. */
  summary?: ReactNode;
  /** Optional right-side actions; rendered outside the toggle button so
   * buttons are never nested. */
  actions?: ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/**
 * Collapsible day section. The content stays mounted while collapsed
 * (draft text, audio playback state survive) and is removed from the
 * tab order via `inert` + hidden from view. Animation is a CSS grid
 * `0fr → 1fr` transition; reduced-motion rules disable it globally.
 */
export function DaySection({
  id,
  title,
  summary,
  actions,
  collapsed,
  onToggle,
  children,
}: DaySectionProps): ReactNode {
  const reactId = useId();
  const bodyId = `djp-day-section-${id}-${reactId}`;
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) {
      return;
    }

    // React 18 has no typed `inert` prop; set the attribute directly so
    // collapsed content is skipped by Tab and screen readers.
    if (collapsed) {
      el.setAttribute("inert", "");
    } else {
      el.removeAttribute("inert");
    }
  }, [collapsed]);

  return (
    <section data-section={id} className={cn("djp-day-section", collapsed ? "is-collapsed" : "")}>
      <div className="djp-day-section__head">
        <button
          type="button"
          className="djp-day-section__toggle"
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          onClick={onToggle}
        >
          {id === "wellbeing" ? (
            <svg className="djp-wellbeing-heart" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.6 12.9 12 21 3.5 13C-2 6.4 6.2-.2 12 6 17.8-.2 26 6.4 20.6 12.9M2 12h5l2-3 3.5 6.2L15 12h4"
                fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <span className="djp-day-section__chevron" aria-hidden="true">▸</span>
          )}
          <span className="djp-day-section__title">{title}</span>
          {collapsed && summary !== undefined && summary !== null ? (
            <span className="djp-day-section__summary">{summary}</span>
          ) : null}
          {id === "wellbeing" && (
            <svg className="djp-wellbeing-arrow" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.5 10L8 5.5 12.5 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>

        {actions ? (
          <div className="djp-day-section__actions">{actions}</div>
        ) : null}
      </div>

      <div
        ref={bodyRef}
        id={bodyId}
        className="djp-day-section__body"
        role="region"
        aria-label={title}
      >
        <div className="djp-day-section__content">{children}</div>
      </div>
    </section>
  );
}
