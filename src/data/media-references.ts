import { App, TFile } from "obsidian";
import { wikiLinkTarget } from "../utils/wiki";

function normalizeTarget(value: string): string {
  return decodeURIComponent(value)
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .toLowerCase();
}

function fileBasename(path: string): string {
  return path.split("/").pop() ?? path;
}

function fileStem(path: string): string {
  const name = fileBasename(path);
  return name.replace(/\.[^.]+$/i, "");
}

export function contentMentionsTarget(
  content: string,
  filePath: string,
): boolean {
  const normalizedPath = normalizeTarget(filePath);
  const normalizedBase = normalizeTarget(fileBasename(filePath));
  const normalizedStem = normalizeTarget(fileStem(filePath));
  const pattern =
    /!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;

  let match: RegExpExecArray | null = pattern.exec(content);
  while (match) {
    const rawTarget = match[1] ?? "";
    const target = normalizeTarget(rawTarget);
    const withoutExtension = normalizeTarget(fileStem(rawTarget));

    if (
      target === normalizedPath ||
      target === normalizedBase ||
      target === normalizedStem ||
      withoutExtension === normalizedStem ||
      target.endsWith(`/${normalizedBase}`)
    ) {
      return true;
    }

    match = pattern.exec(content);
  }

  return false;
}

export async function findMarkdownReferences(
  app: App,
  filePath: string,
  excludePath: string,
): Promise<TFile[]> {
  const candidates = app.vault
    .getMarkdownFiles()
    .filter((file) => file.path !== excludePath);
  const references: TFile[] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const file = candidates[i];
    if (!file) {
      continue;
    }

    try {
      const content = await app.vault.cachedRead(file);
      if (contentMentionsTarget(content, filePath)) {
        references.push(file);
      }
    } catch {
      // A file that cannot be read is treated as an unknown reference.
      // The caller therefore refuses to permanently remove the media.
      references.push(file);
    }

    if (references.length > 20) {
      break;
    }
  }

  return references;
}

export function wikiTargetMatchesPath(
  link: string,
  filePath: string,
): boolean {
  const target = wikiLinkTarget(link);
  if (!target) {
    return false;
  }

  return (
    normalizeTarget(target) === normalizeTarget(filePath) ||
    normalizeTarget(target) === normalizeTarget(fileBasename(filePath))
  );
}
