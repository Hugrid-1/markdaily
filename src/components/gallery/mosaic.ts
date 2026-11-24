// Pure hero-mosaic layout for gallery day cards (variant A): one hero on
// the left (⅔ width, full height) plus a right column of 1–3 tiles. No
// Obsidian imports — covered by unit tests.

export type MosaicMode = "empty" | "single" | "duo" | "trio" | "quad";

export interface MosaicLayout {
  mode: MosaicMode;
  /** First resolvable photo, spans the full media block height. */
  hero: string | null;
  /** Right-column tiles, at most three. */
  tiles: string[];
  /** K for the «+K» badge on the fourth tile (unshown photos). */
  extra: number;
}

export const MOSAIC_MAX_PHOTOS = 4;

/**
 * Build the layout for a day's photo links. Unresolvable links are
 * filtered out and the layout is rebuilt from what is left, so 0/1
 * remaining photos fall back to the simple representations and the hero
 * is always the first resolvable photo.
 */
export function mosaicLayout(
  links: readonly string[],
  resolve: (link: string) => unknown,
): MosaicLayout {
  const resolved = links.filter((link) => resolve(link) != null);

  if (resolved.length === 0) {
    return { mode: "empty", hero: null, tiles: [], extra: 0 };
  }

  if (resolved.length === 1) {
    return {
      mode: "single",
      hero: resolved[0] ?? null,
      tiles: [],
      extra: 0,
    };
  }

  const hero = resolved[0] ?? null;
  const rest = resolved.slice(1);

  if (resolved.length === 2) {
    return { mode: "duo", hero, tiles: rest.slice(0, 1), extra: 0 };
  }

  if (resolved.length === 3) {
    return { mode: "trio", hero, tiles: rest.slice(0, 2), extra: 0 };
  }

  return {
    mode: "quad",
    hero,
    tiles: rest.slice(0, 3),
    extra: resolved.length - MOSAIC_MAX_PHOTOS,
  };
}
