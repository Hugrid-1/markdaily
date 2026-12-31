import { useEffect, useRef } from "react";
import { playExpression } from "./wellbeing-motion";

type Action = "pick" | "reset" | "hover";
type Interaction = (
  button: HTMLButtonElement,
  action: Action,
  pointer?: { x: number; y: number },
) => void;

/** One clock per visible section. A value loaded from disk never triggers a
 * reaction. Only the pressed button plays, even during an optimistic save. */
export function useWellbeingMotion(enabled: boolean) {
  const section = useRef<HTMLDivElement>(null);
  const respond = useRef<Interaction>();

  useEffect(() => {
    const root = section.current;
    if (!enabled || !root) return;
    const doc = root.ownerDocument;
    const win = doc.defaultView ?? window;
    const motion = win.matchMedia("(prefers-reduced-motion: reduce)");
    const icons = Array.from(root.querySelectorAll<SVGSVGElement>(".djp-wellbeing-btn .djp-face"));
    const visible = new Set<SVGSVGElement>();
    let active: SVGSVGElement | undefined;
    let idle: number | undefined;
    let previous: SVGSVGElement | undefined;
    let pressing = false;
    const compact = () => root.clientWidth < 402 || doc.body.classList.contains("is-mobile");
    const canPlay = () => !motion.matches && !doc.hidden && root.isConnected;
    function cancelActive() {
      active?.getAnimations?.({ subtree: true }).forEach((animation) => animation.cancel());
      active = undefined;
      pressing = false;
    }
    function schedule(delay = 4000 + Math.random() * 2000) {
      win.clearTimeout(idle);
      idle = undefined;
      if (!canPlay() || !visible.size) return;
      idle = win.setTimeout(() => {
        idle = undefined;
        if (!canPlay() || !visible.size) return;
        const choices = Array.from(visible).filter(
          (icon) => icon !== previous || visible.size === 1,
        );
        const next = choices[Math.floor(Math.random() * choices.length)];
        if (next) {
          cancelActive();
          active = previous = next;
          playExpression(next, "idle", compact());
        }
        schedule();
      }, delay);
    }
    function visibility() {
      if (!canPlay() || (active && !visible.has(active))) cancelActive();
      if (!canPlay() || !visible.size || idle === undefined) schedule(1500);
    }
    const observer = new win.IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const icon = e.target as SVGSVGElement;
          if (e.isIntersecting && e.intersectionRatio >= 0.5) visible.add(icon);
          else visible.delete(icon);
        }
        visibility();
      },
      { threshold: [0, 0.5] },
    );
    icons.forEach((icon) => observer.observe(icon));
    motion.addEventListener("change", visibility);
    doc.addEventListener("visibilitychange", visibility);
    respond.current = (button, action, pointer) => {
      const icon = button.querySelector<SVGSVGElement>(".djp-face");
      if (!icon || !canPlay()) return;
      if (action === "hover" && pressing && active?.getAnimations?.({ subtree: true }).length)
        return;
      cancelActive();
      active = icon;
      pressing = action !== "hover";
      playExpression(icon, action, compact(), pointer);
      schedule();
    };
    return () => {
      win.clearTimeout(idle);
      observer.disconnect();
      motion.removeEventListener("change", visibility);
      doc.removeEventListener("visibilitychange", visibility);
      cancelActive();
      respond.current = undefined;
    };
  }, [enabled]);
  return { section, respond };
}
