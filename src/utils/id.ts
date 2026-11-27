import { GOAL_ID_PATTERN } from "../constants";

function randomHex(length: number): string {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  // The app exposes window.crypto; unit tests run under Node's webcrypto.
  const cryptoObject =
    typeof window !== "undefined"
      ? window.crypto
      : typeof crypto !== "undefined"
        ? crypto
        : undefined;

  if (cryptoObject?.getRandomValues) {
    cryptoObject.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length);
}

export function createId(prefix = "djp"): string {
  return `${prefix}_${randomHex(12)}`;
}

export function createSafeUid(): string {
  return randomHex(8);
}

function slugifyName(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[’'`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 42);

  if (!normalized) {
    return "goal";
  }

  const first = normalized.charAt(0) ?? "g";
  return GOAL_ID_PATTERN.test(first) || /^[\p{L}|\p{N}]$/u.test(first)
    ? normalized
    : `goal_${normalized}`;
}

export function createGoalId(name: string, existing: Set<string>): string {
  const base = slugifyName(name);
  let candidate = base;
  let attempt = 0;

  while (existing.has(candidate) || !GOAL_ID_PATTERN.test(candidate)) {
    attempt += 1;
    const suffix = attempt === 1 ? createSafeUid() : `${attempt}_${createSafeUid().slice(0, 4)}`;
    candidate = `${base.slice(0, 50)}_${suffix}`;
  }

  return candidate;
}

export function isValidGoalId(value: string): boolean {
  return GOAL_ID_PATTERN.test(value);
}
