import { useState } from "react";
import type { ReactNode } from "react";
import { useDjpContext } from "../ui/DjpProvider";
import { vaultResourceUrl } from "../../data/resource";
import { formatLongDate } from "../../utils/date";
import { cn } from "../../utils/classnames";

interface PhotoTileProps {
  link: string;
  /** Date caption for the accessible name. */
  caption: string;
  /** Opens the lightbox; receives the tile element for focus restore. */
  onOpen: (opener: HTMLElement | null) => void;
}

/**
 * One masonry tile of the «Фото» feed: natural proportions with an
 * aspect-ratio placeholder against layout jumps, lazy decoding, opens the
 * lightbox (never the day itself).
 */
export function PhotoTile({
  link,
  caption,
  onOpen,
}: PhotoTileProps): ReactNode {
  const { app } = useDjpContext();
  const [loaded, setLoaded] = useState(false);
  const url = vaultResourceUrl(app, link);

  return (
    <button
      type="button"
      className={cn(
        "djp-photo-tile",
        loaded ? "is-loaded" : "is-placeholder",
      )}
      aria-label={`Фото из дня ${formatLongDate(caption)}`}
      title={formatLongDate(caption)}
      onClick={(event) => onOpen(event.currentTarget)}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
        />
      ) : (
        <span className="djp-photo-tile__missing" aria-hidden="true">
          🖼
        </span>
      )}
    </button>
  );
}
