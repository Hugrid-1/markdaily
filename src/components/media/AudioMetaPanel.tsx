import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Notice } from "obsidian";
import type { AudioEntry } from "../../types";
import type { AppStore } from "../../data/store";
import {
  AUDIO_TAGS_LIMIT,
  AUDIO_TITLE_MAX_LENGTH,
  normalizeAudioTag,
} from "../../data/audio-meta";
import { errorMessage } from "../../utils/errors";
import { Button, IconButton } from "../ui/Primitives";
import { openDjpModal } from "../ui/Modal";

interface AudioMetaPanelProps {
  close: () => void;
  store: AppStore;
  entry: AudioEntry;
}

export function AudioMetaPanel({
  close,
  store,
  entry,
}: AudioMetaPanelProps): ReactNode {
  const [title, setTitle] = useState(entry.title ?? "");
  const [tags, setTags] = useState<string[]>([...entry.tags]);
  const [tagDraft, setTagDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const addTag = (): void => {
    const tag = normalizeAudioTag(tagDraft);
    if (!tag) {
      setTagDraft("");
      return;
    }

    if (tags.some((item) => item.toLowerCase() === tag.toLowerCase())) {
      setTagDraft("");
      return;
    }

    if (tags.length >= AUDIO_TAGS_LIMIT) {
      new Notice(`Максимум ${AUDIO_TAGS_LIMIT} тегов на запись`, 4_000);
      return;
    }

    setTags([...tags, tag]);
    setTagDraft("");
  };

  const removeTag = (tag: string): void => {
    setTags(tags.filter((item) => item !== tag));
  };

  const save = async (): Promise<void> => {
    setBusy(true);
    try {
      await store.updateAudioMetadata(entry.link, {
        title: title.trim() ? title.trim() : null,
        tags,
      });
      close();
    } catch (error) {
      new Notice(errorMessage(error), 8_000);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    void save();
  };

  return (
    <form className="djp-audio-meta" onSubmit={onSubmit}>
      <label className="djp-field">
        <span>Название</span>
        <input
          className="djp-input"
          value={title}
          placeholder="Например: Мысли о работе"
          maxLength={AUDIO_TITLE_MAX_LENGTH}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
      </label>

      <div className="djp-field">
        <span>Теги</span>
        {tags.length > 0 ? (
          <div className="djp-audio-meta__tags">
            {tags.map((tag) => (
              <span key={tag} className="djp-audio-tag">
                #{tag}
                <IconButton
                  label={`Удалить тег ${tag}`}
                  className="djp-audio-tag__remove"
                  onClick={() => removeTag(tag)}
                  disabled={busy}
                >
                  ✕
                </IconButton>
              </span>
            ))}
          </div>
        ) : (
          <div className="djp-audio-meta__empty">Теги пока не добавлены</div>
        )}

        <div className="djp-audio-meta__add">
          <input
            className="djp-input"
            value={tagDraft}
            placeholder="Новый тег"
            onChange={(event) => setTagDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addTag();
              }
            }}
          />
          <Button
            onClick={addTag}
            disabled={busy || tags.length >= AUDIO_TAGS_LIMIT}
          >
            Добавить
          </Button>
        </div>
      </div>

      <Button
        tone="primary"
        size="large"
        disabled={busy}
        onClick={() => void save()}
      >
        {busy ? "Сохраняю…" : "Сохранить"}
      </Button>
      <Button tone="ghost" onClick={close} disabled={busy}>
        Отмена
      </Button>
    </form>
  );
}

export function openAudioMetaEditor(store: AppStore, entry: AudioEntry): void {
  openDjpModal(store, "Название и теги", (close) => (
    <AudioMetaPanel close={close} store={store} entry={entry} />
  ));
}
