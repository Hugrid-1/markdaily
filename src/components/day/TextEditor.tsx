import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AUTOSAVE_MS } from "../../constants";
import { errorMessage } from "../../utils/errors";
import type { DayStatus } from "../../types";
import type { AppStore } from "../../data/store";
import { StatusPill } from "../ui/Primitives";

interface TextEditorProps {
  store: AppStore;
  date: string;
  body: string;
  status: DayStatus;
  readOnly?: boolean;
  onSave: (body: string) => Promise<void>;
}

export function TextEditor({
  store,
  date,
  body,
  status,
  readOnly = false,
  onSave,
}: TextEditorProps): ReactNode {
  const [draft, setDraft] = useState(body);
  const draftRef = useRef(body);
  const dirtyRef = useRef(false);
  const timerRef = useRef<number | null>(null);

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

  return (
    <div className="djp-text-card">
      <textarea
        className="djp-textarea djp-journal-textarea"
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
    </div>
  );
}
