import { useState } from "react";
import type { ReactNode } from "react";
import { Notice } from "obsidian";
import { Button } from "./Primitives";
import { errorMessage } from "../../utils/errors";
import { normalizeTimeString } from "../../utils/time";

export function TimePickerPanel({
  value,
  onSave,
  onClear,
  close,
}: {
  value: string;
  onSave: (value: string) => Promise<void>;
  onClear: () => Promise<void>;
  close: () => void;
}): ReactNode {
  const [time, setTime] = useState(value);
  const [busy, setBusy] = useState(false);
  const normalized = normalizeTimeString(time);

  const save = async (): Promise<void> => {
    if (!normalized) {
      return;
    }

    setBusy(true);
    try {
      await onSave(normalized);
      close();
    } catch (saveError) {
      new Notice(errorMessage(saveError), 8_000);
    } finally {
      setBusy(false);
    }
  };

  const clear = async (): Promise<void> => {
    setBusy(true);
    try {
      await onClear();
      close();
    } catch (clearError) {
      new Notice(errorMessage(clearError), 8_000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="djp-time-panel">
      <input
        className="djp-time-input"
        type="time"
        value={normalized ?? value}
        step={60}
        onChange={(event) => setTime(event.currentTarget.value)}
        disabled={busy}
      />

      <div className="djp-time-actions">
        <Button tone="ghost" size="large" disabled={busy} onClick={close}>
          Отмена
        </Button>
        {value ? (
          <Button tone="danger" size="large" disabled={busy} onClick={() => void clear()}>
            Очистить
          </Button>
        ) : null}
        <Button
          tone="primary"
          size="large"
          disabled={busy || normalized === null}
          onClick={() => void save()}
        >
          Готово
        </Button>
      </div>
    </div>
  );
}
