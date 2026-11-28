import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useNav } from "./DjpProvider";
import { t } from "../../i18n";

/**
 * Shared sticky header for plugin screens (День, Галерея, Статистика,
 * Цели): «← Назад» returns through the in-plugin history, «🏠 На главную»
 * resets to the dashboard. Not used on the dashboard itself and never
 * inside modals. Modals keep their own Close/Cancel navigation.
 */
export function ScreenHeader({ title }: { title: string }): ReactNode {
  const nav = useNav();
  const snapshot = useSyncExternalStore(nav.subscribe, nav.getSnapshot, nav.getSnapshot);

  return (
    <header className="djp-screen-header" aria-label={t("common.navAria", { title })}>
      {snapshot.canBack ? (
        <button
          type="button"
          className="djp-screen-header__btn djp-screen-header__back"
          onClick={() => void nav.back()}
          aria-label={t("common.backAria")}
          title={t("common.back")}
        >
          <span aria-hidden="true">←</span>
          <span>{t("common.back")}</span>
        </button>
      ) : (
        <span className="djp-screen-header__spacer" aria-hidden="true" />
      )}

      <div className="djp-screen-header__title" aria-hidden="true">
        {title}
      </div>

      <button
        type="button"
        className="djp-screen-header__btn djp-screen-header__home"
        onClick={() => void nav.home()}
        aria-label={t("common.homeAria")}
        title={t("common.home")}
      >
        <span aria-hidden="true">🏠</span>
        <span>{t("common.home")}</span>
      </button>
    </header>
  );
}
