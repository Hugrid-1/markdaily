import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { normalizePath } from "obsidian";
import { AUTOSAVE_MS } from "../../constants";
import { BodyConflict } from "../../data/journal-repository";
import { errorMessage } from "../../utils/errors";
import { cn } from "../../utils/classnames";
import { dayPath } from "../../utils/paths";
import type { DayStatus, EditorMode, EditorSize } from "../../types";
import type { AppStore } from "../../data/store";
import { useDjpContext, useAppSnapshot } from "../ui/DjpProvider";
import { Chip, StatusPill } from "../ui/Primitives";
import { MarkdownPreview } from "./MarkdownPreview";
import { LiveEditor } from "./LiveEditor";
import { t } from "../../i18n";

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
  onSave: (body: string, expected: string) => Promise<string>;
}

const EDITOR_SIZES: Array<{
  value: EditorSize;
  labelKey: "editor.size.compact" | "editor.size.normal" | "editor.size.tall";
}> = [
  { value: "collapsed", labelKey: "editor.size.compact" },
  { value: "normal", labelKey: "editor.size.normal" },
  { value: "expanded", labelKey: "editor.size.tall" },
];

const EDITOR_MODES: Array<{
  value: EditorMode;
  labelKey: "editor.mode.edit" | "editor.mode.live" | "editor.mode.preview";
}> = [
  { value: "edit", labelKey: "editor.mode.edit" },
  { value: "live", labelKey: "editor.mode.live" },
  { value: "preview", labelKey: "editor.mode.preview" },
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
  const base = useRef(body);
  const pending = useRef<Promise<void>>(Promise.resolve());
  const [external, setExternal] = useState<string | null>(null);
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
      base.current = body;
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

  const persist = useCallback(async (): Promise<void> => {
    if (!dirtyRef.current) {
      return;
    }

    const bodyToSave = draftRef.current;

    try {
      base.current = await onSave(bodyToSave, base.current);
      setExternal(null);
    } catch (error) {
      if (error instanceof BodyConflict) setExternal(error.external);
      // Keep the store-level draft flag: an external modify must not
      // silently overwrite a body whose save just failed.
      store.setDraftDirty(date, true);
      dirtyRef.current = true;
      throw error;
    }

    if (draftRef.current === bodyToSave) {
      dirtyRef.current = false;
      store.setDraftDirty(date, false);
    }
  }, [date, onSave, store]);

  const flush = useCallback((): Promise<void> => {
    cancelTimer();
    const task = pending.current.then(persist);
    pending.current = task.catch(() => undefined);
    return task;
  }, [persist]);

  const resolveConflict = (choice: "file" | "draft" | "both") => {
    if (external === null) return;
    cancelTimer();
    if (choice === "file") {
      dirtyRef.current = false;
      store.setDraftDirty(date, false);
      base.current = draftRef.current = external;
      setDraft(external);
      setExternal(null);
      void store.reloadSelectedDay().catch(console.error);
      return;
    }
    base.current = external;
    if (choice === "both") {
      draftRef.current = [external, draftRef.current].filter(Boolean).join("\n\n");
      setDraft(draftRef.current);
    }
    void flush().catch(console.error);
  };

  useEffect(() => {
    const unregister = store.registerFlusher(flush);

    const onVisibilityChange = (): void => {
      if (activeDocument.visibilityState === "hidden") {
        void flush().catch((error) => {
          if (!(error instanceof BodyConflict)) console.error("Journal autosave failed", error);
        });
      }
    };

    const onBeforeUnload = (): void => {
      void flush().catch((error) => {
        console.error("Journal autosave failed before unload", error);
      });
    };

    activeDocument.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      unregister();
      activeDocument.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("beforeunload", onBeforeUnload);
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

  const updateDraft = useCallback(
    (value: string): void => {
      draftRef.current = value;
      dirtyRef.current = true;
      store.setDraftDirty(date, true);
      setDraft(value);
      cancelTimer();
      timerRef.current = window.setTimeout(
        () =>
          void flush().catch((error) => {
            if (!(error instanceof BodyConflict)) console.error(errorMessage(error));
          }),
        AUTOSAVE_MS,
      );
    },
    [date, flush, store],
  );

  const previewText = collapsedPreview(draft);

  return (
    <div className={cn("djp-text-card", collapsed ? "is-collapsed" : "")}>
      {external !== null && (
        <div className="djp-day-error is-warning" role="alert">
          <p>{t("day.conflict")}</p>
          <textarea
            className="djp-textarea"
            readOnly
            aria-label={t("day.fileText")}
            value={external}
          />
          <div className="djp-text-card__tools">
            <button onClick={() => resolveConflict("both")}>{t("day.merge")}</button>
            <button onClick={() => resolveConflict("file")}>{t("day.useFile")}</button>
            <button onClick={() => resolveConflict("draft")}>{t("day.keepDraft")}</button>
          </div>
        </div>
      )}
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
          <span className="djp-text-card__title">{t("day.editor.entry")}</span>
          {collapsed ? (
            <span className="djp-text-card__preview-line">
              {previewText || t("day.editor.placeholder")}
            </span>
          ) : null}
        </button>

        {!readOnly && !collapsed ? (
          <div className="djp-text-card__tools">
            {mode === "edit" ? (
              <div
                className="djp-text-card__sizes"
                role="group"
                aria-label={t("day.editor.sizeAria")}
              >
                {EDITOR_SIZES.filter((size) => size.value !== "collapsed").map((size) => (
                  <Chip
                    key={size.value}
                    active={editorSize === size.value}
                    aria-label={t("day.editor.sizeAriaItem", { label: t(size.labelKey) })}
                    onClick={() => setSize(size.value)}
                  >
                    {t(size.labelKey)}
                  </Chip>
                ))}
              </div>
            ) : null}

            <div
              className="djp-text-card__modes"
              role="group"
              aria-label={t("day.editor.modeAria")}
            >
              {EDITOR_MODES.map((item) => (
                <Chip
                  key={item.value}
                  active={mode === item.value}
                  aria-label={t("day.editor.modeAriaItem", { label: t(item.labelKey) })}
                  onClick={() => setMode(item.value)}
                >
                  {t(item.labelKey)}
                </Chip>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div ref={bodyRef} id="djp-text-editor-body" className="djp-text-card__body">
        <div className="djp-text-card__content">
          {mode === "edit" ? (
            <textarea
              className={cn("djp-textarea", "djp-journal-textarea", `djp-textarea--${editorSize}`)}
              value={draft}
              placeholder={t("day.editor.placeholder")}
              spellCheck
              readOnly={readOnly}
              aria-label={t("day.editor.textAria")}
              onChange={(event) => updateDraft(event.currentTarget.value)}
              onBlur={() =>
                void flush().catch((error) => {
                  if (!(error instanceof BodyConflict)) console.error(errorMessage(error));
                })
              }
            />
          ) : mode === "live" ? (
            <LiveEditor
              app={app}
              draft={draft}
              sourcePath={sourcePath}
              onDraftChange={updateDraft}
              placeholder={t("day.editor.placeholder")}
            />
          ) : (
            <MarkdownPreview app={app} markdown={draft} sourcePath={sourcePath} />
          )}
        </div>
      </div>

      {!readOnly ? (
        <div className="djp-text-status">
          {status === "saving" ? (
            <StatusPill tone="muted">{t("day.editor.saving")}</StatusPill>
          ) : status === "error" ? (
            <StatusPill tone="danger">{t("day.editor.saveError")}</StatusPill>
          ) : dirtyRef.current ? (
            <StatusPill tone="warning">{t("day.editor.pending")}</StatusPill>
          ) : (
            <StatusPill tone="success">{t("day.editor.saved")}</StatusPill>
          )}
        </div>
      ) : null}
    </div>
  );
}
