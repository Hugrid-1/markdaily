import { useEffect, useRef, useState } from "react";
import { forms, t } from "../../i18n";
import { plural } from "../../utils/date";
import { useAppSnapshot } from "../ui/DjpProvider";
import { drawStreak, seconds } from "./streak-painter.mjs";

export function streakLabel(n: number) {
  if (!n) return t("streak.start");
  return n === 1
    ? t("streak.first")
    : t("streak.days", { count: n, days: plural(n, forms("plural.day")) });
}

export function DayFlame({
  days,
  animate = false,
  compact = false,
  onEnd,
}: {
  days: number;
  compact?: boolean;
  animate?: boolean;
  onEnd?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [arrived, setArrived] = useState(false);
  const reduce = useAppSnapshot().settings.reduceMotion;
  const finished = useRef(onEnd);
  finished.current = onEnd;

  useEffect(() => {
    const el = canvas.current;
    if (!el || days < 1) return;
    const doc = el.ownerDocument;
    const win = doc.defaultView ?? window;
    const motion = win.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      elapsed = 0,
      previous = 0;
    let visible = true;
    const duration = seconds(days) * 1000;
    let done = !animate;
    function draw(now: number) {
      win.cancelAnimationFrame(frame);
      if (doc.hidden || !visible || !el) {
        previous = 0;
        return;
      }
      if (previous) elapsed += Math.min(100, now - previous);
      previous = now;
      const progress = done || reduce || motion.matches ? 1 : Math.min(1, elapsed / duration);
      const fade = drawStreak(
        el,
        days,
        progress,
        0,
        doc.body.classList.contains("theme-dark"),
        compact,
      );
      if (fade >= 0.5 && !done) setArrived(true);
      if (progress < 1) {
        frame = win.requestAnimationFrame(draw);
      } else if (!done) {
        done = true;
        finished.current?.();
      }
    }
    const update = () => draw(win.performance.now());
    const bounds = new ResizeObserver(update);
    bounds.observe(el);
    const visibility = new IntersectionObserver((entries) => {
      visible = !!entries[0]?.isIntersecting;
      update();
    });
    visibility.observe(el);
    const theme = new MutationObserver(update);
    theme.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
    doc.addEventListener("visibilitychange", update);
    motion.addEventListener("change", update);
    update();
    return () => {
      win.cancelAnimationFrame(frame);
      doc.removeEventListener("visibilitychange", update);
      motion.removeEventListener("change", update);
      bounds.disconnect();
      visibility.disconnect();
      theme.disconnect();
    };
  }, [days, animate, compact, reduce]);
  const current = !animate || arrived || reduce ? days : days - 1;
  return (
    <div className={compact ? "djp-fire is-mini" : "djp-fire"}>
      <canvas ref={canvas} aria-hidden="true" />
      <strong key={current} className={animate && arrived && !reduce ? "is-arriving" : ""}>
        {streakLabel(current)}
      </strong>
    </div>
  );
}
