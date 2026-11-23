import { App, TFile, normalizePath } from "obsidian";
import { wikiLinkTarget } from "../utils/wiki";

export function resolveVaultFile(app: App, linkOrPath: string): TFile | null {
  const target =
    wikiLinkTarget(linkOrPath) ??
    linkOrPath.replace(/\\/g, "/").replace(/^\/+/, "");

  const decoded = (() => {
    try {
      return decodeURIComponent(target);
    } catch {
      return target;
    }
  })();

  const exact = app.vault.getAbstractFileByPath(normalizePath(decoded));
  if (exact instanceof TFile) {
    return exact;
  }

  const lowerName = decoded.split("/").pop()?.toLowerCase() ?? "";
  const candidates = app.vault
    .getFiles()
    .filter(
      (file) =>
        file.basename.toLowerCase() ===
          lowerName.replace(/\.[^.]+$/u, "") ||
        file.name.toLowerCase() === lowerName,
    );

  return candidates.length === 1 ? candidates[0] ?? null : null;
}

export function vaultResourceUrl(
  app: App,
  linkOrPath: string,
): string | null {
  const file = resolveVaultFile(app, linkOrPath);
  if (!file) {
    return null;
  }

  try {
    return app.vault.adapter.getResourcePath(file.path);
  } catch {
    try {
      return app.vault.getResourcePath(file);
    } catch {
      return null;
    }
  }
}
