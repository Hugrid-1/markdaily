import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useNav } from "./DjpProvider";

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
    <header className="djp-screen-header" aria-label={`Навигация: ${title}`}>
      {snapshot.canBack ? (
        <button
          type="button"
          className="djp-screen-header__btn djp-screen-header__back"
          onClick={() => void nav.back()}
          aria-label="Назад к предыдущему экрану"
          title="Назад"
        >
          <span aria-hidden="true">←</span>
          <span>Назад</span>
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
        aria-label="На главную"
        title="На главную"
      >
        <span aria-hidden="true">🏠</span>
        <span>На главную</span>
      </button>
    </header>
  );
}
