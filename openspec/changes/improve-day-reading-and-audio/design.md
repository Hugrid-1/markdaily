# Design: improve-day-reading-and-audio

## Context

Экран дня собран в `DayScreen` из `TextEditor`, `PhotoSection`,
`VoiceSection`, `GoalsSection`, `WellbeingSection` и `DaySummary`;
`closed = data.closedAt !== null` уже пробрасывается как `readOnly/locked`,
но заблокированные контролы остаются на экране. `AudioEntry` содержит только
`link/duration/createdAt`; нормализация старых записей — в
`normalizeAudioEntries` (day-schema.ts). Мутации дня идут через
`applyDayMutation` с clone → mutate → persist и очередью `queueDay`. Секции
сейчас — просто `div.djp-section` с `SectionTitle`. Настройки проходят через
`validateSettings` → `saveSettings` (persist + перечитывание целей/статистики).

## Goals / Non-Goals

**Goals:**

- Обратимая additive-миграция `AudioEntry` (title/tags) без смены
  `SCHEMA_VERSION` и без миграционных ошибок на старых файлах.
- Read-only как отдельное представление (пропы `readOnly`), а не CSS-эмуляция.
- Один переиспользуемый `DaySection` с сохранением смонтированного контента.
- Preview через стандартный `MarkdownRenderer` Obsidian с корректным
  Component lifecycle.

**Non-Goals:**

- CodeMirror / Live Preview / WYSIWYG; waveform, Web Audio API; аудиотека и
  поиск по тегам; closing-modal с переносом задач; конфетти; hero-мозаика
  галереи; изменение `manifest.json`/`versions.json`.

## Decisions

1. **SCHEMA_VERSION остаётся 2.** `title` и `tags` — опциональные additive
   поля: старые значения нормализуются в `null`/`[]` при чтении, запись
   опускает пустые `title`/`tags`, поэтому старые версии плагина и старые
   файлы остаются совместимы. Альтернатива — bump версии без пользы.
2. **Нормализация — чистый модуль `src/data/audio-meta.ts`.** Функции
   `normalizeAudioTitle` / `normalizeAudioTag` / `normalizeAudioTags` не
   импортируют `obsidian` — покрываются unit-тестами напрямую.
   `normalizeAudioEntries` в day-schema переиспользует их.
3. **`updateAudioMetadata(link, patch)` в store через `applyDayMutation`.**
   Ключ записи — стабильный `link`; persist через существующий
   `journal.setAudio`. Snapshot-безопасность: все места клонирования
   (day-schema `cloneDay`, store `cloneDay`, `journal-repository.setAudio`,
   `persistMediaOrder`) копируют `tags` новым массивом.
4. **UI-предпочтения в `JournalSettings` + лёгкий `saveUiPreferences`.**
   `editorSize: "collapsed"|"normal"|"expanded"` и
   `daySections: { media, goals, wellbeing }` (true = свёрнута) валидируются
   в `validateSettings`; отдельный метод store персистит их без тяжёлого
   `saveSettings` (который перечитывает цели, статистику и галерею).
5. **Автосворачивание — локальное состояние, не предпочтения.** В закрытом
   дне `DayScreen` держит `manualOverrides` поверх «свёрнуто по умолчанию»;
   переключение в closed-режиме не пишет в настройки. Смена даты или
   закрытия сбрасывает overrides.
6. **`DaySection` — CSS grid `0fr → 1fr` + `inert`.** Контент всегда
   смонтирован; свёрнутый — `inert` через ref-эффект (React 18 не имеет
   типизированного `inert`) + `visibility: hidden`. Кнопка заголовка и
   actions — соседи в flex-строке (без вложенных кнопок). reduced-motion
   гасит transition глобальными правилами `body.djp-reduced-motion`.
7. **Preview = `MarkdownRenderer.render(app, markdown, el, sourcePath,
   component)`** с собственным `Component` на каждый рендер и `unload()` при
   cleanup; контейнер очищается стандартным DOM API. sourcePath —
   `normalizePath(dayPath(settings, date))`. Чекбоксы после рендера
   переводятся в `disabled`. Режим — локальное состояние: закрытый день
   всегда preview сохранённого `body`; редактируемый — `edit` по умолчанию,
   preview рендерит текущий `draft` (несохранённое видно сразу).
8. **Эквалайзер — CSS-анимация `scaleY` 4 столбиков** внутри play-кнопки
   только при фактическом `playing` (существующие события `play/pause/
   ended` — единственный источник истины, состояние activeLink не
   дублируется). Без `animation-fill-mode: forwards` глобальные
   reduced-motion правила останавливают анимацию в статичном состоянии;
   дополнительно `animation: none` для `body.djp-reduced-motion`.
9. **Read-only представления:** `PhotoSection`/`VoiceSection` получают явный
   `readOnly`; `GoalCard` — `readOnly` вместо `locked`-стиля (интерактив не
   рендерится вовсе); `WellbeingSection` при read-only рендерит статичные
   факты. `DaySummary` — раскрытый блок сверху, подсказка про read-only
   убирается (состояние видно из обложки и отсутствия контролов).

## Risks / Trade-offs

- [`MarkdownRenderer` API зависит от версии Obsidian] → используется
  публичный статический `MarkdownRenderer.render`, присутствующий в
  obsidian ^1.7.2; ошибки рендера ловятся и показывают fallback-текст.
- [grid `0fr → 1fr` не анимируется в старых WebView] → переход деградирует
  до мгновенного переключения (контент не теряется); Obsidian Android
  (Chromium ≥ 107) анимирует корректно.
- [Preview при каждом вводе символа пересоздаёт DOM] → preview не получает
  ввод; рендер происходит только при переключении режима.
- [Расхождение сводки и секций при подсчётах] → считаются из одного
  `DayData` снапшота в `DayScreen`.
- [Сохранение предпочтений при каждом тапе пишет data.json] → запись
  асинхронная и редкая (пользовательские действия), ошибки показываются
  Notice.

## Migration Plan

Additive-изменение формата: деплой заменой main.js/styles.css в тестовом
vault; старые заметки читаются как есть, `title`/`tags` появляются при
редактировании метаданных. Откат — возврат предыдущего main.js без правки
данных.

## Open Questions

Нет — решения зафиксированы выше.
