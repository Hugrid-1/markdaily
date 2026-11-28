const WIKI_LINK_PATTERN =
  /!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/;

export function normalizeWikiLink(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const match = WIKI_LINK_PATTERN.exec(trimmed);
  if (!match?.[1]) {
    return `![[${trimmed.replace(/\\/g, "/").replace(/^\/+/, "")}]]`;
  }

  const target = match[1].trim().replace(/\\/g, "/").replace(/^\/+/, "");
  return target ? `![[${target}]]` : null;
}

export function wikiLinkTarget(link: string): string | null {
  const match = WIKI_LINK_PATTERN.exec(link);
  const target = match?.[1]?.trim();
  return target ? target.replace(/\\/g, "/").replace(/^\/+/, "") : null;
}

export function mediaExtension(name: string, mimeType: string): string {
  // Codecs parameters ("audio/webm;codecs=opus") must not break the match:
  // MediaRecorder reports them, and without this split every recording
  // ended up with a meaningless ".bin" extension.
  const mime = mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  const extensionFromName = /\.([a-z0-9]{2,5})$/i.exec(name)?.[1]?.toLowerCase();

  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  if (mime === "image/avif") return "avif";
  if (mime === "image/heic") return "heic";
  if (mime === "image/heif") return "heif";
  if (mime === "video/mp4") return "mp4";
  if (mime === "audio/webm") return "webm";
  if (mime === "audio/mp4") return "m4a";
  if (mime === "audio/mpeg") return "mp3";
  if (mime === "audio/ogg") return "ogg";
  if (mime === "audio/wav") return "wav";
  if (mime === "audio/x-m4a") return "m4a";
  if (mime === "audio/aac") return "aac";

  if (extensionFromName) {
    return extensionFromName;
  }

  const mimeSuffix = /^audio\/([a-z0-9.+-]+)$/i.exec(mime)?.[1];
  return mimeSuffix?.replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
}

export function sanitizeFileNamePart(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function createMediaFileName(
  date: string,
  originalName: string,
  extension: string,
): string {
  // Local time: a file recorded late in the evening must not carry a
  // UTC timestamp that disagrees with the day note it belongs to.
  const now = new Date();
  const pad = (value: number): string => String(value).padStart(2, "0");
  const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const stem = sanitizeFileNamePart(
    originalName.replace(/\.[^.]+$/u, "").slice(0, 40),
  );
  const safeStem = stem || "media";
  return `${date}_${timestamp}_${safeStem}.${extension}`;
}
