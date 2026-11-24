# Design: iteration-3-navigation-gallery-day-close

## Context

Экраны плагина — пять типов Obsidian view (`dashboard/day/gallery/stats/goals`),
навигация сейчас — прямые `leaf.setViewState({type})` в обёртках views и
`main.openView` (переиспользует существующий leaf типа). Текст и аудио уже
финализируются через `store.registerFlusher` + `store.flushAll()`
(`TextEditor`, `VoiceSection`); `closeDay(date)` — один `applyDayMutation`
с `journal.setClosedAt`. Галерея: `GalleryState` (поиск/фильтры/пагинация
по 24 дня), `DayCardData` содержит `photos: string[]`; карточка рендерит
мозаику из всех ссылок подряд. Клетки календаря: `monthCalendarMatrix`
уже начинается с понедельника. Настроение — значения 1–5 с цветами
`--color-red/orange/yellow/green/pink` (обложка дня). Изменение mood/
energy/photos/audio/stats идёт через `applyDayMutation` → `applySavedDay`
→ `bumpCalculations` → `statsVersion++`, поэтому `statsVersion` — готовый
ключ инвалидации кэшей.

## Goals / Non-Goals

**Goals:**

- История экранов внутри плагина с контекстом и направлением перехода;
  sticky-шапка; безопасный уход из дня через существующий flusher.
- Три режима галереи, hero-мозаика, masonry-лента, lightbox, годовая
  мозаика с кэшем summaries по `statsVersion`.
- Ритуал завершения с необязательным highlight и «Огнём дня» на чистых
  CSS keyframes + inline SVG.
- Вся чистая логика (history, mosaic, feed, годовые клетки, flame tier,
  highlight, состояние ритуала) — отдельные модули без `obsidian`,
  покрытые unit-тестами.

**Non-Goals:**

- Weekly Review, «В этот день», обложка дня, фокус на завтра, перенос
  целей, AI-итоги, темы, CodeMirror/WYSIWYG, редактирование фото в
  lightbox, глобальная навигация в модалках, новые аудиофичи, stories,
  внешний animation framework, FLIP/morphing между modal и view.

## Decisions

1. **Чистый `NavigationController` + Obsidian-обёртка.**
   `src/navigation/navigation.ts` — только состояние и правила
   (push/back/home/replaceContext, дедупликация, direction, overlay),
   без импорта `obsidian` — покрывается unit-тестами. Навигатор в
   `src/navigation/navigator.ts` выполняет leaf-работу, flush и Notice.
   Контроллер доступен React через `DjpContextValue.nav`.
2. **История — массив записей `{screen, selectedDate?, galleryTab?,
   galleryYear?, query?, scrollTop?, ...}`.** `back()` снимает верхнюю
   запись и возвращает направление «back»; `home()` сбрасывает историю до
   одной записи дашборда. Смена режима галереи и переход день→день
   обновляют текущую запись (`replaceCurrent`), а не добавляют. Повторный
   переход с совпадающим ключом (screen + selectedDate/galleryTab) — no-op.
   Ephemeral-состояние живёт только в памяти контроллера.
3. **Scroll-восстановление через hook.** Каждый экран регистрирует свой
   scroll-контейнер: при прокрутке scrollTop пишется в текущую запись
   (пассивный listener), при появлении — восстанавливается из записи
   после двойного rAF. Анимация входа — класс `djp-nav-enter-forward/back`
   на 200 мс; направление выдаётся контроллером одноразово
   (`consumeTransition`), повторный переход просто перезапускает класс.
4. **Строгий flush при уходе.** `store.flushAllStrict()` пробрасывает
   первую ошибку после показа Notice; навигатор не выполняет переход до
   успешного flush. Существующий `flushAll()` остаётся для onClose/onunload.
5. **Hero-мозаика — чистая функция `mosaicLayout(links, resolve)`.**
   Фильтрует неразрешённые ссылки, возвращает `{mode: 0|1|2|3|4+,
   hero, tiles, extra}`; разметка — flex (hero 66.666% + колонка 33.333%
   с flex-плитками), что гарантирует отсутствие пустых дорожек при любом
   N. «+K» — absolute-бейдж на четвёртой плитке под существующими badge.
6. **Фотолента — производная от уже загруженных страниц галереи.**
   `buildPhotoFeed(cards)` группирует фото по датам (новые сверху) и
   строит плоский список для lightbox; `photoFeedNeedsMore()` решает,
   продолжать ли `loadGalleryPage()` (пока photos < 6 и не конец списка).
   Masonry — CSS columns (2 на телефоне, 3–4 на ПК), плитки с
   `break-inside: avoid` и aspect-ratio placeholder до загрузки.
7. **Lightbox — отдельный Obsidian `Modal`.** Регистрирует себя в
   контроллере как overlay: `nav.back()` при активном overlay закрывает
   его вместо навигации. Zoom — transform scale по pointer-событиям
   (pinch по расстоянию между указателями, double-tap 1↔2), сброс при
   смене фото. Focus trap — keydown Tab по focusable внутри modal,
   возврат фокуса на источник через сохранённый `document.activeElement`.
8. **Годовые summaries — кэш в store по `year|statsVersion`.**
   `yearSummaries(year)` читает `metadataCache.getFileCache(file)`
   (frontmatter уже содержит `djp_goals`, `djp_media.photos`,
   `djp_meta`), fallback — `journal.getDay`. Рендер месяца — по
   `monthCalendarMatrix`; миниатюры месяцев монтируются по
   IntersectionObserver, `loading="lazy"` против 365 одновременных
   загрузок. Клетка — кнопка с aria-label (дата/настроение/фото/цели/
   highlight); на coarse-pointer тап показывает popover с кнопкой
   «Открыть день».
9. **Highlight — additive `djp_meta.highlight`.**
   `normalizeHighlight` (trim, ≤ 240, пустое → null) в `day-schema`;
   `dayFromFrontmatter` читает, `applyDayToDocument` пишет только непустое;
   оба `cloneDay` копируют. `closeDay(date, {highlight})` — одна
   `applyDayMutation` (highlight + closedAt). `SCHEMA_VERSION` остаётся 2.
10. **Ритуал закрытия — конечный автомат `close-ritual.ts`** (чистый,
    тестируемый): `form → saving → celebrate | form+error`. Модалка в фазе
    celebrate рендерит ту же компоновку, что DaySummary, и ждёт явного
    «Ок»; автозакрытие — запасной механизм через 20 с (обратная связь по
    итогам первой живой проверки: сцена замедлена до ~1,5–2 с и не
    закрывается сама). Экран дня монтирует DaySummary с `ignite` —
    каскад кольца (ratio 0 → ratio через rAF, существующие
    transition-delay точек) и розжиг пламени. Ошибка возвращает `form`
    с сообщением, праздник не запускается.
11. **`DayFlame` — inline SVG с 4 слоями** (внешний/средний/внутренний +
    ореол), `data-tier` от чистой `flameTier(total, ratio)`; по обратной
    связи пламя стоит на «пьедестале» рядом с кольцом, а не внутри него,
    чтобы не пересекаться с процентом; анимации — CSS keyframes на
    transform (scaleY/skew, transform-origin bottom), idle-покачивание
    3–5 %; пауза через `animation-play-state` при `document.hidden` и вне
    IntersectionObserver; reduced-motion — статичный финальный кадр.
    Частицы — 6–12 абсолютных элементов только для `gold`,
    `pointer-events: none`, `aria-hidden`.
12. **Sticky-шапка — общий компонент `ScreenHeader`** на djp-токенах,
    `position: sticky`, `padding-top: env(safe-area-inset-top)`, кнопки
    ≥ 44 px, focus-visible; видимость «Назад» — из контроллера (`canBack`).

## Risks / Trade-offs

- Замена view через `setViewState` перемонтирует React — компенсируется
  восстановлением контекста из записи истории ( scrollTop, режим, дата).
- Множественные leaves плагина: навигатор всегда берёт существующий leaf
  целевого типа, иначе `getLeaf(true)` — дубликаты не создаются.
- CSS columns меняет порядок чтения по колонкам, но внутри группы даты
  порядок DOM сохраняется — компромисс против JS-masonry.
- `metadataCache` может отставать от свежезаписанных файлов — fallback на
  чтение файла гарантирует корректность summaries.
