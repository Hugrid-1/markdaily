import { useState } from "react";
import type { ReactNode } from "react";
import { useDjpContext } from "../ui/DjpProvider";
import { vaultResourceUrl } from "../../data/resource";
import { formatLongDate } from "../../utils/date";

import { t } from "../../i18n";
interface PhotoTileProps {
  link: string;
  /** Date caption for the accessible name. */
  caption: string;
  /** Opens the lightbox; receives the tile element for focus restore. */
  onOpen: (opener: HTMLElement | null) => void;
}

/**
 * One masonry tile of the «Фото» feed: natural proportions with a
 * 3:4 aspect-ratio placeholder on the <img> itself against layout jumps,
 * lazy decoding, opens the lightbox (never the day itself).
 *
 * Rendered as div[role=button], not <button>: Chromium's button-internal
 * layout collapses the tile to ~28 px and clips the image no matter the
 * display/aspect-ratio overrides — a plain div sizes correctly.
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
    <div
      className="djp-photo-tile"
      role="button"
      tabIndex={0}
      aria-label={t("gallery.tileAria", { date: formatLongDate(caption) })}
      title={formatLongDate(caption)}
      onClick={(event) => onOpen(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(event.currentTarget);
        }
      }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          className={loaded ? "is-loaded" : ""}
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
    </div>
  );
}
