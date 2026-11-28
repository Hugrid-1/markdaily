import { useState } from "react";
import type { ReactNode } from "react";
import { Notice } from "obsidian";
import { errorMessage } from "../../utils/errors";
import { Button, StatusPill } from "../ui/Primitives";

import { t } from "../../i18n";
export function MediaActionPanel({
  close,
  onUnlink,
  onDelete,
  hasFile,
}: {
  close: () => void;
  onUnlink: () => Promise<void>;
  onDelete: () => Promise<void>;
  hasFile: boolean;
}): ReactNode {
  const [busy, setBusy] = useState<null | "unlink" | "delete">(null);

  const run = async (
    mode: "unlink" | "delete",
    action: () => Promise<void>,
  ): Promise<void> => {
    setBusy(mode);
    try {
      await action();
      close();
    } catch (error) {
      new Notice(errorMessage(error), 8_000);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="djp-action-panel">
      <Button
        size="large"
        disabled={busy !== null}
        onClick={() => void run("unlink", onUnlink)}
      >
        {busy === "unlink" ? t("media.unlinkBusy") : t("media.unlink")}
      </Button>

      <Button
        tone="danger"
        size="large"
        disabled={busy !== null || !hasFile}
        onClick={() => void run("delete", onDelete)}
      >
        {busy === "delete" ? t("media.deleteBusy") : t("media.deleteFile")}
      </Button>

      <div className="djp-action-panel__hint">
        {hasFile
          ? t("media.deleteHint")
          : t("media.missingHint")}
        <StatusPill>{t("media.otherDaysSafe")}</StatusPill>
      </div>

      <Button tone="ghost" onClick={close} disabled={busy !== null}>
        {t("common.cancel")}
      </Button>
    </div>
  );
}
