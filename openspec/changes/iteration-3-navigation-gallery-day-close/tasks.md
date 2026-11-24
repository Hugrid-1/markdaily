# Tasks

## 1. Пакет 3A: навигация

- [ ] 1.1 Создать чистый `src/navigation/navigation.ts`: типы ScreenId/ScreenEntry, NavigationController (push с дедупликацией, back, home, replaceCurrent, direction, overlay, subscribe) и покрыть unit-тестами (push/back/home, дедупликация, табы галереи, overlay)
- [ ] 1.2 Создать `src/navigation/navigator.ts` (leaf-переиспользование, flushAllStrict перед уходом, Notice при ошибке), подключить store.navigator и DjpContextValue.nav, перевести views/commands на навигатор
- [ ] 1.3 Sticky-шапка `ScreenHeader` (Back/Home, ≥ 44 px, focus-visible, safe-area, скрытие Back на главной и при пустой истории) на экранах День/Галерея/Статистика/Цели
- [ ] 1.4 Scroll-восстановление и slide+fade переходы (hook useScreenNav, CSS keyframes, reduceMotion), день→день и табы галереи через replaceCurrent
- [ ] 1.5 Проверить навигацию: цепочка История → Back контекст → Home чистит, уход из дня финализирует текст/аудио, ошибка сохранения не уходит

## 2. Пакет 3B: hero-мозаика

- [ ] 2.1 Чистая `mosaicLayout(links, resolve)` (0/1/2/3/4+, фильтрация неразрешённых, extra) + unit-тесты
- [ ] 2.2 DayCard: квадратный медиаблок hero + колонка плиток, «+K» на четвёртой плитке, сохранение дат/бейджей/вуали/индикаторов

## 3. Пакет 3B: режимы, фотолента, lightbox

- [ ] 3.1 Табы «Дни / Фото / Год» в GalleryScreen с пустыми состояниями, режим в записи истории (replaceCurrent), поиск/фильтры/год не сбрасываются
- [ ] 3.2 Чистые `buildPhotoFeed`/`photoFeedNeedsMore` + unit-тесты (пагинация не застревает на днях без фото), masonry-лента с заголовками дат, lazy/async, aspect-ratio placeholder
- [ ] 3.3 Lightbox (Modal): prev/next, счётчик, дата, клавиатура, Escape, свайпы, double-tap/pinch zoom со сбросом, «Открыть день», битый файл; overlay-регистрация в истории, focus trap, возврат фокуса/прокрутки; открытие из PhotoSection
- [ ] 3.4 PhotoTile: клик — lightbox (не день), доступное имя с датой

## 4. Пакет 3B: годовая мозаика

- [ ] 4.1 `yearSummaries(year)` в store с кэшем по statsVersion (metadataCache + fallback), чистая логика клеток + unit-тесты
- [ ] 4.2 YearMosaic: выбор года, 12 месяцев (понедельник), 4 состояния клеток, lazy-миниатюры по IntersectionObserver, сведения при hover/focus/tap, клик → день (popover на coarse-pointer), 360 px без overflow

## 5. Пакет 3C: highlight и ритуал

- [ ] 5.1 `highlight: string | null` в DayData: normalizeHighlight, dayFromFrontmatter, applyDayToDocument (только непустое), emptyDay, оба cloneDay; round-trip unit-тесты (legacy, trim→null, clone, round-trip)
- [ ] 5.2 `closeDay(date, {highlight})` — одна applyDayMutation; reopen сохраняет highlight
- [ ] 5.3 Чистый автомат `close-ritual.ts` + unit-тесты (ошибка не возвращает success); модалка завершения: прогресс, настроение/энергия, фото/аудио, нейтральные невыполненные цели, highlight draft ≤ 240, Cancel/Save busy

## 6. Пакет 3C: «Огонь дня» и сцена

- [ ] 6.1 `flameTier(total, ratio)` + unit-тесты всех порогов; DayFlame (inline SVG, 4 слоя, transform-origin снизу, aria-hidden)
- [ ] 6.2 Сцена после каждого успешного close: фаза celebrate в модалке → DaySummary ignite (каскад кольца, факты, highlight-цитата), aria-live итог, фокус на summary; частицы (≤ 12, только gold)
- [ ] 6.3 Тихое догорание: idle 3–5 %, пауза при document.hidden/невидимости, статичное пламя при reducedMotion, badge long-term цели

## 7. Стили и доступность

- [ ] 7.1 Стили на djp-токенах: шапка, переходы, табы, masonry, lightbox, годовая мозаика, пламя, сцена; 360 px, фокус-ринги, светлые/тёмные темы

## 8. Интеграция и проверка

- [ ] 8.1 Прогнать `npx tsc --noEmit`, `npm run build`, `npx vitest run` — без регрессий; `openspec validate iteration-3-navigation-gallery-day-close --strict`
- [ ] 8.2 Деплой в тестовый vault, Android-архив, финальный отчёт
