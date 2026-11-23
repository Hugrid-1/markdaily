import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { AppSnapshot } from "../../types";

export function AppShell({
  snapshot,
  children,
}: {
  snapshot: AppSnapshot;
  children: ReactNode;
}): ReactNode {
  const { accentColor, reduceMotion } = snapshot.settings;

  const style = {
    "--djp-accent": accentColor,
  } as CSSProperties;

  // Obsidian modals mount outside .djp-root, so the accent color and the
  // reduced-motion opt-out must also live on document.body.
  useEffect(() => {
    document.body.style.setProperty("--djp-accent", accentColor);
    document.body.classList.toggle("djp-reduced-motion", reduceMotion);
    return () => {
      document.body.style.removeProperty("--djp-accent");
      document.body.classList.remove("djp-reduced-motion");
    };
  }, [accentColor, reduceMotion]);

  return (
    <div
      className={`djp-root${reduceMotion ? " djp-reduced-motion" : ""}`}
      style={style}
    >
      {children}
    </div>
  );
}
