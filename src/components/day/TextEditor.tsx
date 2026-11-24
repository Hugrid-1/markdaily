import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { normalizePath } from "obsidian";
import { AUTOSAVE_MS } from "../../constants";
import { errorMessage } from "../../utils/errors";
import { cn } from "../../utils/classnames";
import { dayPath } from "../../utils/paths";
import type { DayStatus, EditorMode, EditorSize } from "../../types";
import type { AppStore } from "../../data/store";
import { useDjpContext, useAppSnapshot } from "../ui/DjpProvider";
import { Chip, StatusPill } from "../ui/Primitives";
import { MarkdownPreview } from "./MarkdownPreview";
import { LiveEditor } from "./LiveEditor";

interface TextEditorProps {
  store: AppStore;
  date: string;
  body: string;
  status: DayStatus;
  readOnly?: boolean;
  editorSize?: EditorSize;
  editorMode?: EditorMode;
  onEditorSizeChange?: (size: EditorSize) => void;
  onEditorModeChange?: (mode: EditorMode) => void;
  onSave: (body: string) => Promise<void>;
}

const EDITOR_SIZES: Array<{ value: EditorSize; label: string }> = [
  { value: "collapsed", label: "Компактно" },
  { value: "normal", label: "Обычный" },
  { value: "expanded", label: "Высокий" },
];

const EDITOR_MODES: Array<{ value: EditorMode; label: string }> = [
  { value: "edit", label: "✏️ Редактирование" },
  { value: "live", label: "⚡ Динамика" },
  { value: "preview", label: "👁 Просмотр" },
];

/** First line preview for the collapsed state, trimmed to stay compact. */
function collapsedPreview(draft: string): string {
  const firstLine =
    draft
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}…` : firstLine;
}

export function TextEditor({
  store,
  date,
  body,
  status,
  readOnly = false,
  editorSize = "normal",
  editorMode = "edit",
  onEditorSizeChange,
  onEditorModeChange,
  onSave,
}: TextEditorProps): ReactNode {
  const { app } = useDjpContext();
  const snapshot = useAppSnapshot();
  const [draft, setDraft] = useState(body);
  const draftRef = useRef(body);
  const dirtyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  // Closed days always read preview; editable days follow the saved mode.
  const mode: EditorMode = readOnly ? "preview" : editorMode;
  // Closed days always start readable (preview, not compact); collapsing
  // there is a local toggle and never rewrites the editor-size preference.
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const collapsed = readOnly ? localCollapsed : editorSize === "collapsed";
  const bodyRef = useRef<HTMLDivElement>(null);
  const sourcePath = normalizePath(dayPath(snapshot.settings, date));

  useEffect(() => {
    if (!dirtyRef.current) {
      draftRef.current = body;
      setDraft(body);
    }
  }, [body, date]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) {
      return;
    }

    // Keep the editor mounted while collapsed (cursor + draft survive);
    // `inert` removes it from tab order and random taps.
    if (collapsed) {
      el.setAttribute("inert", "");
    } else {
      el.removeAttribute("inert");
    }
  }, [collapsed]);

  const cancelTimer = (): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const flush = useCallback(async (): Promise<void> => {
    cancelTimer();

    if (!dirtyRef.current) {
      return;
    }

    const bodyToSave = draftRef.current;

    try {
      await onSave(bodyToSave);
    } catch (error) {
      dirtyRef.current = true;
      throw error;
    }

    if (draftRef.current === bodyToSave) {
      dirtyRef.current = false;
    }
  }, [onSave]);

  useEffect(() => {
    const unregister = store.registerFlusher(flush);

    const onVisibilityChange = (): void => {
      if (globalThis.document.visibilityState === "hidden") {
        void flush().catch((error) => {
          console.error("Journal autosave failed", error);
        });
      }
    };

    const onBeforeUnload = (): void => {
      void flush().catch((error) => {
        console.error("Journal autosave failed before unload", error);
      });
    };

    globalThis.document.addEventListener(
      "visibilitychange",
      onVisibilityChange,
    );
    globalThis.window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      unregister();
      globalThis.document.removeEventListener(
        "visibilitychange",
        onVisibilityChange,
      );
      globalThis.window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flush, store]);

  const setSize = (size: EditorSize): void => {
    onEditorSizeChange?.(size);
  };

  const setMode = (next: EditorMode): void => {
    onEditorModeChange?.(next);
  };

  const toggleCollapsed = (): void => {
    if (readOnly) {
      setLocalCollapsed((value) => !value);
      return;
    }

    setSize(collapsed ? "normal" : "collapsed");
  };

  const updateDraft = useCallback((value: string): void => {
    draftRef.current = value;
    dirtyRef.current = true;
    setDraft(value);
    cancelTimer();
    timerRef.current = window.setTimeout(
      () => void flush().catch((error) => {
        console.error(errorMessage(error));
      }),
      AUTOSAVE_MS,
    );
  }, [flush]);

  const previewText = collapsedPreview(draft);

  return (
    <div className={cn("djp-text-card", collapsed ? "is-collapsed" : "")}>
      <div className="djp-text-card__head">
        <button
          type="button"
          className="djp-text-card__toggle"
          aria-expanded={!collapsed}
          aria-controls="djp-text-editor-body"
          onClick={toggleCollapsed}
        >
          <span className="djp-day-section__chevron" aria-hidden="true">
            ▸
          </span>
          <span className="djp-text-card__title">Запись</span>
          {collapsed ? (
            <span className="djp-text-card__preview-line">
              {previewText || "Что произошло сегодня?"}
            </span>
          ) : null}
        </button>

        {!readOnly && !collapsed ? (
          <div className="djp-text-card__tools">
            {mode === "edit" ? (
              <div
                className="djp-text-card__sizes"
                role="group"
                aria-label="Размер редактора"
              >
                {EDITOR_SIZES.filter((size) => size.value !== "collapsed").map(
                  (size) => (
                    <Chip
                      key={size.value}
                      active={editorSize === size.value}
                      aria-label={`Размер редактора: ${size.label}`}
                      onClick={() => setSize(size.value)}
                    >
                      {size.label}
                    </Chip>
                  ),
                )}
              </div>
            ) : null}

            <div
              className="djp-text-card__modes"
              role="group"
              aria-label="Режим отображения"
            >
              {EDITOR_MODES.map((item) => (
                <Chip
                  key={item.value}
                  active={mode === item.value}
                  aria-label={`Режим: ${item.label}`}
                  onClick={() => setMode(item.value)}
                >
                  {item.label}
                </Chip>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div
        ref={bodyRef}
        id="djp-text-editor-body"
        className="djp-text-card__body"
      >
        <div className="djp-text-card__content">
          {mode === "edit" ? (
            <textarea
              className={cn(
                "djp-textarea",
                "djp-journal-textarea",
                `djp-textarea--${editorSize}`,
              )}
              value={draft}
              placeholder="Что произошло сегодня?"
              spellCheck
              readOnly={readOnly}
              aria-label="Текст дневниковой записи"
              onChange={(event) => updateDraft(event.currentTarget.value)}
              onBlur={() => void flush().catch((error) => {
                console.error(errorMessage(error));
              })}
            />
          ) : mode === "live" ? (
            <LiveEditor
              app={app}
              draft={draft}
              sourcePath={sourcePath}
              onDraftChange={updateDraft}
              placeholder="Что произошло сегодня?"
            />
          ) : (
            <MarkdownPreview
              app={app}
              markdown={draft}
              sourcePath={sourcePath}
            />
          )}
        </div>
      </div>

      {!readOnly ? (
        <div className="djp-text-status">
          {status === "saving" ? (
            <StatusPill tone="muted">Сохранение…</StatusPill>
          ) : status === "error" ? (
            <StatusPill tone="danger">Ошибка сохранения</StatusPill>
          ) : dirtyRef.current ? (
            <StatusPill tone="warning">Изменения будут сохранены</StatusPill>
          ) : (
            <StatusPill tone="success">Сохранено</StatusPill>
          )}
        </div>
      ) : null}
    </div>
  );
}
