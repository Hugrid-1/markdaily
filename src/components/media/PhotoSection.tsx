import { useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { Notice } from "obsidian";
import type { DayData } from "../../types";
import { useDjpContext } from "../ui/DjpProvider";
import { Button, IconButton, Skeleton } from "../ui/Primitives";
import { useSortable } from "../../hooks/useSortable";
import {
  resolveVaultFile,
  vaultResourceUrl,
} from "../../data/resource";
import { errorMessage } from "../../utils/errors";
import { openDjpModal } from "../ui/Modal";
import { openLightbox } from "../gallery/Lightbox";
import { MediaActionPanel } from "./MediaActionPanel";

export function PhotoSection({
  data,
  readOnly = false,
}: {
  data: DayData;
  readOnly?: boolean;
}): ReactNode {
  const { app, store } = useDjpContext();
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const key = data.photos.join("|");
  const sortable = useSortable(
    data.photos,
    key,
    async (from, to) => {
      await store.movePhoto(from, to);
    },
    !busy && !readOnly,
  );

  const handleFiles = async (
    event: ChangeEvent<HTMLInputElement>,
    kind: "camera" | "gallery",
  ): Promise<void> => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);

    if (files.length === 0) {
      return;
    }

    setBusy(true);

    try {
      const result = await store.addPhotoFiles(files);

      if (result.errors.length > 0) {
        new Notice(
          `Сохранено ${result.links.length}; сбой: ${result.errors.join("\n")}`,
          10_000,
        );
      } else {
        new Notice(
          kind === "camera"
            ? "Фото добавлено в день"
            : `Добавлено фото: ${result.links.length}`,
          3_000,
        );
      }
    } catch (error) {
      new Notice(`Не удалось добавить фото: ${errorMessage(error)}`, 8_000);
    } finally {
      input.value = "";
      setBusy(false);
    }
  };

  const openCamera = (): void => {
    const input = cameraInput.current;
    if (!input) {
      return;
    }

    input.setAttribute("capture", "environment");
    input.click();
  };

  const openActions = (link: string): void => {
    const file = resolveVaultFile(app, link);
    const hasFile = file !== null;

    openDjpModal(store, "Действия с фото", (close) => (
      <MediaActionPanel
        close={close}
        hasFile={hasFile}
        onUnlink={async () => {
          const result = await store.removePhoto(link, false);
          if (result.message) {
            new Notice(result.message);
          }
        }}
        onDelete={async () => {
          const result = await store.removePhoto(link, true);
          if (result.message) {
            new Notice(result.message, 8_000);
          } else {
            new Notice("Файл перемещён в корзину", 3_000);
          }
        }}
      />
    ));
  };

  // Lightbox over the day's photos; «Открыть день» is hidden — the day
  // is already on screen.
  const openPhotoLightbox = (index: number): void => {
    openLightbox({
      store,
      photos: data.photos.map((photo) => ({ link: photo, date: data.date })),
      startIndex: index,
    });
  };

  return (
    <section className="djp-media-section" aria-label="Фото дня">
      {readOnly ? null : (
        <>
          <div className="djp-media-toolbar">
            <Button
              tone="primary"
              size="large"
              disabled={busy}
              onClick={openCamera}
            >
              {busy ? "Сохранение…" : "📷 Камера"}
            </Button>
            <Button
              size="large"
              disabled={busy}
              onClick={() => galleryInput.current?.click()}
            >
              🖼 Галерея
            </Button>
          </div>

          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => void handleFiles(event, "camera")}
          />
          <input
            ref={galleryInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => void handleFiles(event, "gallery")}
          />
        </>
      )}

      {busy && data.photos.length === 0 ? (
        <Skeleton lines={4} />
      ) : sortable.items.length === 0 ? (
        <div className="djp-photo-empty">
          {readOnly
            ? "Фотографий в этот день не добавлено."
            : "Сделайте или выберите фото дня — порядок можно менять перетаскиванием."}
        </div>
      ) : (
        <div className="djp-photo-grid" ref={sortable.containerRef}>
          {sortable.items.map((link, index) => {
            const url = vaultResourceUrl(app, link);
            const isDragging = sortable.draggingIndex === index;

            return (
              <div
                key={link}
                data-sort-index={index}
                className={`djp-photo${isDragging ? " is-dragging" : ""}`}
              >
                {url ? (
                  <img
                    src={url}
                    alt={`Фото ${index + 1}`}
                    loading="lazy"
                    decoding="async"
                    onClick={() => openPhotoLightbox(index)}
                  />
                ) : (
                  <div className="djp-photo__missing">
                    <span aria-hidden="true">🖼</span>
                    <small>Файл недоступен</small>
                  </div>
                )}

                {readOnly ? null : (
                  <>
                    <span
                      className="djp-photo__handle"
                      role="button"
                      tabIndex={0}
                      aria-label={`Переместить фото ${index + 1}`}
                      onPointerDown={(event) => sortable.beginDrag(event, index)}
                    >
                      ⠿
                    </span>

                    <IconButton
                      className="djp-photo__remove"
                      label="Удалить фото"
                      onClick={() => openActions(link)}
                      disabled={busy}
                    >
                      ✕
                    </IconButton>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
