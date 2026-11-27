import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { AppSnapshot } from "../../types";

/** Mounted AppShell instances using the body-level settings. The accent
 * variable and the reduced-motion class live on the body of the active
 * document (Obsidian modals mount outside .djp-root), so the last view to
 * unmount must be the one that removes them. */
let bodySettingsMounts = 0;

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

  useEffect(() => {
    const body = activeDocument.body;
    body.style.setProperty("--djp-accent", accentColor);
    bodySettingsMounts += 1;
    body.classList.toggle("djp-reduced-motion", reduceMotion);
    return () => {
      bodySettingsMounts -= 1;
      if (bodySettingsMounts <= 0) {
        body.style.removeProperty("--djp-accent");
        body.classList.remove("djp-reduced-motion");
      }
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
