# Tasks

## 1. Аудио: модель, нормализация, persistence (Пакет 4, данные)

- [ ] 1.1 Добавить `title: string | null` и `tags: string[]` в `AudioEntry`; создать чистый модуль `src/data/audio-meta.ts` (лимиты 80/12/32, нормализация названия и тегов); проверить unit-тестами нормализацию строки, старого объекта, сохранённых полей, очистки названия, `#`/пустых/дубликатов (`npx vitest run tests/audio-meta.test.ts`)
- [ ] 1.2 Обновить `normalizeAudioEntries`, `applyDayToDocument` (опускать пустые title/tags), `cloneDay` (глубокая копия tags), `addAudioBlob` (title: null, tags: []), `journal-repository.setAudio` и `persistMediaOrder`; добавить obsidian-mock alias в Vitest; покрыть round-trip `dayFromFrontmatter → applyDayToDocument` и глубокое копирование тестами (`npx vitest run`)
- [ ] 1.3 Добавить `updateAudioMetadata(link, patch)` в store через `applyDayMutation` с нормализацией входа; ошибки в модалке показываются Notice

## 2. Аудио: UI метаданных и эквалайзер (Пакеты 4–5)

- [ ] 2.1 Модалка «Название и теги»: поле названия, список тегов с удалением, добавление по кнопке и Enter, сохранение с busy-состоянием; в списке аудио показывать title/`Запись N`, теги как `#тег`, кнопку редактирования в редактируемом дне и скрыть её в read-only; проверить на типах и сборке
- [ ] 2.2 Эквалайзер: `is-playing` по факту воспроизведения (play/pause/ended), акцентная рамка карточки, CSS `scaleY`-анимация без layout shift, статичный индикатор при `reduceMotion`/prefers-reduced-motion; проверить визуально по коду стилей и class-логике

## 3. Read-only представления (Пакет 2)

- [ ] 3.1 `PhotoSection`: явный проп `readOnly` — скрыть камеру/галерею/удаление/drag-ручки; `VoiceSection`: проп `readOnly` — скрыть запись/импорт/внешний диктофон/подсказки/меню ⋮, оставить плеер; проверить отсутствие кнопок в разметке read-only
- [ ] 3.2 `GoalCard`/`GoalsSection` read-only: статичное представление (`Тренировка — выполнено`, `Чтение — 24 из 30`), enum — выбранное значение, нейтральное состояние binary без красного, интерактив вне Tab-order; скрыть «Настроить»/«Создать цель» в закрытом дне
- [ ] 3.3 `WellbeingSection` read-only: статичные `🙂 Хорошо` / `💡 Бодр` вместо двух рядов кнопок, `—`/скрытие при пустых значениях
- [ ] 3.4 `DaySummary`: раскрытый блок сверху без подсказки read-only, время закрытия, кольцо целей, настроение/энергия, фото/аудио, кнопка «Изменить»

## 4. Секции и автосворачивание (Пакет 1)

- [ ] 4.1 Создать `DaySection` (chevron, сводка, actions вне кнопки, `aria-expanded`/`aria-controls`, keyboard, focus-visible, touch ≥ 44 px, grid `0fr → 1fr`, контент смонтирован, `inert` + вне Tab-order при свёрнутом); подключить «Медиа», «Цели и трекеры», «Самочувствие» с краткими сводками
- [ ] 4.2 Предпочтения секций: `daySections` в `JournalSettings` + `validateSettings` + `saveUiPreferences` (без перечитывания целей/статистики); в редактируемом дне переключение пишет предпочтение; проверить сохранение
- [ ] 4.3 Автосворачивание в закрытом дне: сводка раскрыта, секции свёрнуты по умолчанию, ручное раскрытие через локальные overrides, предпочтения обычного режима не перезаписываются; проверено чистой функцией состояния секций (unit-тест)

## 5. Редактор и Markdown preview (Пакет 3)

- [ ] 5.1 Размеры редактора: `collapsed/normal/expanded`, `editorSize` в настройках, адаптивная высота expanded через clamp, header с превью в collapsed; переключение не стирает draft/autosave/flush и не теряет курсор; проверить `npx vitest run` + типами
- [ ] 5.2 Markdown preview: переключатель «Редактирование/Просмотр» в редактируемом дне, preview актуального draft через `MarkdownRenderer` + `Component` lifecycle + sourcePath из `dayPath`, disabled чекбоксы, read-only контейнер; закрытый день по умолчанию показывает rendered body; текст и preview не показываются одновременно

## 6. Стили и доступность

- [ ] 6.1 Стили на `--djp-*` токенах: секции, header редактора, markdown-preview, эквалайзер, теги/названия аудио, статичные цели/самочувствие; фокус-ринги, 44 px, 360 px без горизонтального overflow, читаемость в светлой/тёмной темах; `body.djp-reduced-motion` отключает эквалайзер и accordion

## 7. Интеграция и проверка

- [ ] 7.1 Прогнать `npx tsc --noEmit`, `npm run build`, `npx vitest run` — без регрессий
- [ ] 7.2 Проверить по коду: закрытый день без кнопок редактирования, аудио играет, Tab-order свёрнутых секций, reduceMotion-поведение, 360 px
- [ ] 7.3 `openspec validate improve-day-reading-and-audio --strict` проходит

## Workflow follow-up

- Коммиты по пакетам (данные/аудио, read-only+секции, редактор+стили).
- Деплой в тестовый vault (без data.json) и сборка Android-архива — после
  приёмки пользователем; сам change не архивировать до приёмки.
