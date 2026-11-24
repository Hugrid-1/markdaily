// Pure photo-feed logic for the «Фото» gallery tab — no Obsidian imports,
// covered by unit tests. The feed derives from already-loaded gallery
// pages and groups photos by date without ever mixing dates.

import type { DayCardData } from "../../types";

export interface FeedPhoto {
  link: string;
  date: string;
  /** Position of the photo within its day. */
  indexInDay: number;
}

export interface PhotoFeedGroup {
  date: string;
  photos: FeedPhoto[];
}

export interface PhotoFeed {
  /** Date groups, newest first (matching the gallery order). */
  groups: PhotoFeedGroup[];
  /** Flat list in feed order — the lightbox navigation set. */
  flat: FeedPhoto[];
}

/** Build the masonry feed and the flat lightbox set from loaded cards. */
export function buildPhotoFeed(cards: readonly DayCardData[]): PhotoFeed {
  const groups: PhotoFeedGroup[] = [];
  const flat: FeedPhoto[] = [];

  for (const card of cards) {
    if (card.photos.length === 0) {
      continue;
    }

    const photos: FeedPhoto[] = [];
    for (let index = 0; index < card.photos.length; index += 1) {
      const link = card.photos[index];
      if (!link) {
        continue;
      }
      const photo: FeedPhoto = { link, date: card.date, indexInDay: index };
      photos.push(photo);
      flat.push(photo);
    }

    if (photos.length > 0) {
      groups.push({ date: card.date, photos });
    }
  }

  return { groups, flat };
}

/** Minimum number of visible photos before the feed stops asking for more
 * pages (a page full of days without photos must not blind the feed). */
export const PHOTO_FEED_MIN_PHOTOS = 6;

/**
 * True when pagination should continue: the loaded results contain too
 * few photos, more dates exist, and no query search is in progress
 * (search results are authoritative and must not be extended).
 */
export function photoFeedNeedsMore(args: {
  visiblePhotos: number;
  loadedCount: number;
  totalDates: number;
  query: string;
}): boolean {
  if (args.query.trim()) {
    return false;
  }
  if (args.visiblePhotos >= PHOTO_FEED_MIN_PHOTOS) {
    return false;
  }
  return args.loadedCount < args.totalDates;
}
