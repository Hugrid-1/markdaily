import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Component, MarkdownRenderer, normalizePath } from "obsidian";
import type { App } from "obsidian";
import { AUTOSAVE_MS } from "../../constants";
import { errorMessage } from "../../utils/errors";
import { cn } from "../../utils/classnames";
import { dayPath } from "../../utils/paths";
import type { DayStatus, EditorSize } from "../../types";
import type { AppStore } from "../../data/store";
import { useDjpContext, useAppSnapshot } from "../ui/DjpProvider";
import { Chip, StatusPill } from "../ui/Primitives";

interface TextEditorProps {
  store: AppStore;
  date: string;
  body: string;
  status: DayStatus;
  readOnly?: boolean;
  editorSize?: EditorSize;
  onEditorSizeChange?: (size: EditorSize) => void;
  onSave: (body: string) => Promise<void>;
}

const EDITOR_SIZES: Array<{ value: EditorSize; label: string }> = [
  { value: "collapsed", label: "Компактно" },
  { value: "normal", label: "Обычный" },
  { value: "expanded", label: "Высокий" },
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

interface MarkdownPreviewProps {
  app: App;
  markdown: string;
  sourcePath: string;
}

/**
 * Rendered Markdown via the standard Obsidian renderer. Each render owns a
 * fresh `Component`; it is unloaded on cleanup so listeners never leak.
 * The preview is strictly read-only: checkboxes are disabled so they can
 * never flip markdown behind the store's back.
 */
function MarkdownPreview({
  app,
  markdown,
  sourcePath,
}: MarkdownPreviewProps): ReactNode {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }

    el.textContent = "";
    const component = new Component();
    component.load();
    let cancelled = false;

    MarkdownRenderer.render(app, markdown, el, sourcePath, component)
      .then(() => {
        if (cancelled) {
          return;
        }
        el
          .querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
          .forEach((checkbox) => {
            checkbox.disabled = true;
          });
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }
        console.error("Markdown preview failed", error);
        const fallback = document.createElement("div");
        fallback.className = "djp-markdown-preview__fallback";
        fallback.textContent = "Не удалось отобразить запись";
        el.textContent = "";
        el.appendChild(fallback);
      });

    return () => {
      cancelled = true;
      component.unload();
      el.textContent = "";
    };
  }, [app, markdown, sourcePath]);

  return <div className="djp-markdown-preview" ref={containerRef} />;
}

export function TextEditor({
  store,
  date,
  body,
  status,
  readOnly = false,
  editorSize = "normal",
  onEditorSizeChange,
  onSave,
}: TextEditorProps): ReactNode {
  const { app } = useDjpContext();
  const snapshot = useAppSnapshot();
  const [draft, setDraft] = useState(body);
  const draftRef = useRef(body);
  const dirtyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  // null until the user picks a mode; closed days always read preview.
  const [userMode, setUserMode] = useState<"edit" | "preview" | null>(null);
  const mode = readOnly ? "preview" : (userMode ?? "edit");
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

  const toggleCollapsed = (): void => {
    if (readOnly) {
      setLocalCollapsed((value) => !value);
      return;
    }

    setSize(collapsed ? "normal" : "collapsed");
  };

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

            <div
              className="djp-text-card__modes"
              role="group"
              aria-label="Режим отображения"
            >
              <Chip
                active={mode === "edit"}
                aria-label="Режим: редактирование"
                onClick={() => setUserMode("edit")}
              >
                ✏️ Редактирование
              </Chip>
              <Chip
                active={mode === "preview"}
                aria-label="Режим: просмотр"
                onClick={() => setUserMode("preview")}
              >
                👁 Просмотр
              </Chip>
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
              onChange={(event) => {
                const value = event.currentTarget.value;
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
              }}
              onBlur={() => void flush().catch((error) => {
                console.error(errorMessage(error));
              })}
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
