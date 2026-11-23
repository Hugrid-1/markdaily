import { useMemo } from "react";
import type { App } from "obsidian";
import { vaultResourceUrl } from "../data/resource";

export function useResourceUrl(
  app: App,
  link: string | null | undefined,
): string | null {
  return useMemo(() => {
    if (!link) {
      return null;
    }

    return vaultResourceUrl(app, link);
  }, [app, link]);
}
