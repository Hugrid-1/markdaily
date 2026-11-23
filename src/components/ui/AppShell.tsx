import type { CSSProperties, ReactNode } from "react";
import type { AppSnapshot } from "../../types";

export function AppShell({
  snapshot,
  children,
}: {
  snapshot: AppSnapshot;
  children: ReactNode;
}): ReactNode {
  const style = {
    "--djp-accent": snapshot.settings.accentColor,
  } as CSSProperties;

  return (
    <div
      className={`djp-root${snapshot.settings.reduceMotion ? " djp-reduced-motion" : ""}`}
      style={style}
    >
      {children}
    </div>
  );
}
